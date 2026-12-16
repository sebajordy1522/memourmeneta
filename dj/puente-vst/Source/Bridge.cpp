#include "Bridge.h"

namespace fusion
{
struct Bridge::Slot
{
    std::unique_ptr<juce::AudioPluginInstance> plugin;
    std::unique_ptr<juce::DocumentWindow> window;
    juce::AudioBuffer<float> buffer;
    juce::MidiBuffer midi;
    juce::CriticalSection processLock;
    int block = 256;
    juce::String name;
};

// Ventana de la interfaz del plugin: al cerrarla solo se oculta (el plugin sigue sonando)
struct EditorWindow final : juce::DocumentWindow
{
    EditorWindow (const juce::String& title, juce::AudioProcessorEditor* ed)
        : DocumentWindow (title, juce::Colour (0xff151922), DocumentWindow::closeButton | DocumentWindow::minimiseButton)
    {
        setUsingNativeTitleBar (true);
        setContentOwned (ed, true);
        setResizable (ed->isResizable(), false);
        setAlwaysOnTop (true);
        centreWithSize (getWidth(), getHeight());
    }
    void closeButtonPressed() override { setVisible (false); }
};

Bridge::Bridge (juce::StringArray extra) : extraFolders (std::move (extra))
{
    formats.addDefaultFormats();
    auto dir = juce::File::getSpecialLocation (juce::File::userApplicationDataDirectory).getChildFile ("FusionDJ").getChildFile ("PuenteVST");
    dir.createDirectory();
    cacheFile = dir.getChildFile ("plugins.xml");
    deadMansPedal = dir.getChildFile ("plugins-que-fallaron.txt");
    if (auto xml = juce::parseXML (cacheFile)) known.recreateFromXml (*xml);
}

Bridge::~Bridge() { closeAll(); }

int Bridge::numLoaded() const { const juce::ScopedLock sl (lock); return (int) slots.size(); }

juce::var Bridge::pluginList() const
{
    juce::Array<juce::var> list;
    juce::StringArray seen;
    // el mismo plugin instalado en dos carpetas sale una sola vez: la copia más nueva; la lista, por nombre
    auto types = known.getTypes();
    std::stable_sort (types.begin(), types.end(), [] (const auto& a, const auto& b) { return a.lastFileModTime > b.lastFileModTime; });
    juce::Array<juce::PluginDescription> chosen;
    for (auto& d : types)
    {
        if (d.isInstrument) continue;   // solo efectos: los instrumentos no tienen entrada de audio
        const auto key = d.pluginFormatName + "|" + d.manufacturerName + "|" + d.name + "|" + juce::String (d.uniqueId);
        if (seen.contains (key)) continue;
        seen.add (key);
        chosen.add (d);
    }
    std::stable_sort (chosen.begin(), chosen.end(), [] (const auto& a, const auto& b) { return a.name.compareIgnoreCase (b.name) < 0; });
    for (auto& d : chosen)
    {
        auto* o = new juce::DynamicObject();
        o->setProperty ("id", d.createIdentifierString());
        o->setProperty ("name", d.name);
        o->setProperty ("vendor", d.manufacturerName);
        o->setProperty ("format", d.pluginFormatName);
        o->setProperty ("category", d.category);
        list.add (juce::var (o));
    }
    return list;
}

void Bridge::scan (const std::function<void (float, const juce::String&)>& progress)
{
    // quitar de la lista los plugins que ya no están instalados
    for (auto& d : known.getTypes())
        if (juce::File::isAbsolutePath (d.fileOrIdentifier) && ! juce::File (d.fileOrIdentifier).exists())
            known.removeType (d);
    for (auto* format : formats.getFormats())
    {
        auto paths = format->getDefaultLocationsToSearch();
        for (auto& f : extraFolders) paths.addIfNotAlreadyThere (juce::File (f));
        if (paths.getNumPaths() == 0) continue;
        juce::PluginDirectoryScanner scanner (known, *format, paths, true, deadMansPedal, false);
        juce::String name;
        for (;;)
        {
            progress (scanner.getProgress(), format->getName() + ": " + scanner.getNextPluginFileThatWillBeScanned());
            if (! scanner.scanNextFile (true, name)) break;
        }
        for (auto& failed : scanner.getFailedFiles()) if (log) log ("No se pudo leer: " + failed);
    }
    if (auto xml = known.createXml()) xml->writeTo (cacheFile);
    progress (1.0f, {});
}

std::shared_ptr<Bridge::Slot> Bridge::getSlot (int id) const
{
    const juce::ScopedLock sl (lock);
    auto it = slots.find (id);
    return it == slots.end() ? nullptr : it->second;
}

juce::var Bridge::load (const juce::String& id, double sampleRate, int block, juce::String& error)
{
    auto desc = known.getTypeForIdentifierString (id);
    if (desc == nullptr) { error = U8("El plugin no está en la lista (vuelve a buscar plugins)"); return {}; }
    block = juce::jlimit (32, 8192, block);

    // los plugins se crean en el hilo principal (algunos VST3 lo exigen)
    auto created = juce::MessageManager::callSync ([&]() -> std::unique_ptr<juce::AudioPluginInstance>
    {
        juce::String err;
        auto p = formats.createPluginInstance (*desc, sampleRate, block, err);
        if (p == nullptr) { error = err.isNotEmpty() ? err : "No se pudo abrir el plugin"; return nullptr; }
        // estéreo de entrada y salida si el plugin lo acepta
        juce::AudioProcessor::BusesLayout stereo;
        stereo.inputBuses.add (juce::AudioChannelSet::stereo());
        stereo.outputBuses.add (juce::AudioChannelSet::stereo());
        if (p->getBusCount (true) > 0 && p->checkBusesLayoutSupported (stereo)) p->setBusesLayout (stereo);
        p->enableAllBuses();
        p->setRateAndBufferSizeDetails (sampleRate, block);
        p->prepareToPlay (sampleRate, block);
        return p;
    });
    if (! created.has_value() || *created == nullptr) { if (error.isEmpty()) error = "No se pudo abrir el plugin"; return {}; }

    auto slot = std::make_shared<Slot>();
    slot->plugin = std::move (*created);
    slot->block = block;
    slot->name = desc->name;
    const int ch = juce::jmax (2, slot->plugin->getTotalNumInputChannels(), slot->plugin->getTotalNumOutputChannels());
    slot->buffer.setSize (ch, block);

    int id_;
    { const juce::ScopedLock sl (lock); id_ = nextSlot++; slots[id_] = slot; }

    juce::Array<juce::var> params;
    const auto& ps = slot->plugin->getParameters();
    for (int i = 0; i < ps.size(); ++i)
    {
        auto* o = new juce::DynamicObject();
        o->setProperty ("i", i);
        o->setProperty ("name", ps[i]->getName (64));
        o->setProperty ("value", ps[i]->getValue());
        params.add (juce::var (o));
    }
    auto* r = new juce::DynamicObject();
    r->setProperty ("slot", id_);
    r->setProperty ("name", desc->name);
    r->setProperty ("vendor", desc->manufacturerName);
    r->setProperty ("format", desc->pluginFormatName);
    r->setProperty ("latency", slot->plugin->getLatencySamples());
    r->setProperty ("editor", slot->plugin->hasEditor());
    r->setProperty ("params", params);
    if (log) log ("Cargado: " + desc->name + " (ranura " + juce::String (id_) + ")");
    return juce::var (r);
}

void Bridge::unload (int id)
{
    std::shared_ptr<Slot> slot;
    { const juce::ScopedLock sl (lock); auto it = slots.find (id); if (it == slots.end()) return; slot = it->second; slots.erase (it); }
    if (log) log ("Liberado: " + slot->name);
    // se destruye en el hilo principal, cuando ya nadie lo está usando
    juce::MessageManager::callAsync ([slot]() mutable
    {
        const juce::ScopedLock pl (slot->processLock);
        slot->window = nullptr;
        if (slot->plugin) slot->plugin->releaseResources();
        slot->plugin = nullptr;
    });
}

void Bridge::closeAll()
{
    std::vector<int> ids;
    { const juce::ScopedLock sl (lock); for (auto& [k, v] : slots) ids.push_back (k); }
    for (int id : ids) unload (id);
}

void Bridge::openEditor (int id, const juce::String& title)
{
    auto slot = getSlot (id);
    if (slot == nullptr) return;
    juce::MessageManager::callAsync ([slot, title]
    {
        if (slot->plugin == nullptr) return;
        if (slot->window == nullptr)
        {
            auto* ed = slot->plugin->hasEditor() ? slot->plugin->createEditorIfNeeded() : nullptr;
            if (ed == nullptr) ed = new juce::GenericAudioProcessorEditor (*slot->plugin);
            slot->window = std::make_unique<EditorWindow> (title, ed);
        }
        slot->window->setVisible (true);
        slot->window->toFront (true);
    });
}

bool Bridge::processPacket (juce::MemoryBlock& packet)
{
    if (packet.getSize() < 8) return false;
    auto* head = static_cast<const uint32_t*> (packet.getData());
    const int id = (int) head[0], n = (int) head[1];
    if (n <= 0 || packet.getSize() < 8 + (size_t) n * 8) return false;
    auto* L = reinterpret_cast<float*> (static_cast<char*> (packet.getData()) + 8);
    auto* R = L + n;
    auto slot = getSlot (id);
    if (slot == nullptr) return true;   // ranura cerrada: el audio vuelve tal cual
    const juce::ScopedLock pl (slot->processLock);
    if (slot->plugin == nullptr) return true;
    auto& buf = slot->buffer;
    for (int done = 0; done < n; done += slot->block)
    {
        const int m = juce::jmin (slot->block, n - done);
        buf.clear();
        buf.copyFrom (0, 0, L + done, m);
        buf.copyFrom (1, 0, R + done, m);
        juce::AudioBuffer<float> view (buf.getArrayOfWritePointers(), buf.getNumChannels(), m);
        slot->midi.clear();
        slot->plugin->processBlock (view, slot->midi);
        juce::FloatVectorOperations::copy (L + done, view.getReadPointer (0), m);
        juce::FloatVectorOperations::copy (R + done, view.getReadPointer (view.getNumChannels() > 1 ? 1 : 0), m);
    }
    return true;
}

juce::var Bridge::handle (const juce::var& msg, const std::function<void (const juce::var&)>& send)
{
    const auto cmd = msg["cmd"].toString();
    auto reply = [&] (const juce::String& type) { auto* o = new juce::DynamicObject(); o->setProperty ("type", type); if (msg.hasProperty ("req")) o->setProperty ("req", msg["req"]); return o; };

    if (cmd == "hello")
    {
        auto* o = reply ("hello");
        o->setProperty ("name", "FusionDJ Puente VST");
        o->setProperty ("version", 2);
        o->setProperty ("loaded", numLoaded());
        juce::StringArray f; for (auto* fm : formats.getFormats()) f.add (fm->getName());
        o->setProperty ("formats", f.joinIntoString (", "));
        return juce::var (o);
    }
    if (cmd == "list" || cmd == "scan")
    {
        if (cmd == "scan" || known.getNumTypes() == 0)
        {
            if (log) log (U8("Buscando plugins…"));
            scan ([&] (float p, const juce::String& cur)
            {
                auto* s = new juce::DynamicObject(); s->setProperty ("type", "scan"); s->setProperty ("progress", p); s->setProperty ("current", cur);
                send (juce::var (s));
            });
        }
        auto* o = reply ("plugins");
        o->setProperty ("plugins", pluginList());
        return juce::var (o);
    }
    if (cmd == "load")
    {
        juce::String err;
        auto r = load (msg["id"].toString(), (double) msg.getProperty ("sampleRate", 48000.0), (int) msg.getProperty ("block", 256), err);
        if (r.isVoid()) { auto* o = reply ("error"); o->setProperty ("msg", err); return juce::var (o); }
        r.getDynamicObject()->setProperty ("type", "loaded");
        if (msg.hasProperty ("req")) r.getDynamicObject()->setProperty ("req", msg["req"]);
        return r;
    }
    if (cmd == "unload") { unload ((int) msg["slot"]); return {}; }
    if (cmd == "param")
    {
        if (auto slot = getSlot ((int) msg["slot"]))
        {
            const auto& ps = slot->plugin->getParameters();
            const int i = (int) msg["index"];
            if (juce::isPositiveAndBelow (i, ps.size())) ps[i]->setValueNotifyingHost (juce::jlimit (0.0f, 1.0f, (float) (double) msg["value"]));
        }
        return {};
    }
    if (cmd == "getParams")
    {
        auto* o = reply ("params");
        juce::Array<juce::var> vals, texts;
        if (auto slot = getSlot ((int) msg["slot"]))
            for (auto* p : slot->plugin->getParameters()) { vals.add (p->getValue()); texts.add (p->getCurrentValueAsText().substring (0, 24)); }
        o->setProperty ("values", vals);
        o->setProperty ("texts", texts);
        return juce::var (o);
    }
    if (cmd == "getState")
    {
        // ajustes completos del plugin (lo que guarda un DAW en su proyecto), en base64
        auto* o = reply ("state");
        if (auto slot = getSlot ((int) msg["slot"]))
        {
            juce::MemoryBlock mb;
            { const juce::ScopedLock pl (slot->processLock); if (slot->plugin) slot->plugin->getStateInformation (mb); }
            o->setProperty ("data", juce::Base64::toBase64 (mb.getData(), mb.getSize()));   // base64 estándar
        }
        return juce::var (o);
    }
    if (cmd == "setState")
    {
        auto* o = reply ("state");
        if (auto slot = getSlot ((int) msg["slot"]))
        {
            juce::MemoryOutputStream mo;
            juce::MemoryBlock mb;
            if (juce::Base64::convertFromBase64 (mo, msg["data"].toString()) && (mb = mo.getMemoryBlock()).getSize() > 0)
            {
                const juce::ScopedLock pl (slot->processLock);
                if (slot->plugin) slot->plugin->setStateInformation (mb.getData(), (int) mb.getSize());
                o->setProperty ("ok", true);
            }
        }
        return juce::var (o);
    }
    if (cmd == "editor") { openEditor ((int) msg["slot"], msg.getProperty ("title", "Plugin").toString()); return {}; }
    auto* o = reply ("error"); o->setProperty ("msg", "Orden desconocida: " + cmd);
    return juce::var (o);
}
} // namespace fusion
