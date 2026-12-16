// FusiónDJ · Puente VST3/AU
// Escucha en ws://127.0.0.1:47800 (solo este computador). FusiónDJ le manda el audio del FX de un deck,
// el puente lo pasa por el plugin y lo devuelve. Uso: FusionVSTBridge [--puerto 47800] [--carpeta /ruta/plugins] [--integrado]
// --integrado: lo abre la app de escritorio de FusiónDJ; arranca minimizado.
#include <juce_audio_utils/juce_audio_utils.h>
#include "Bridge.h"

namespace fusion
{
class Client final : public juce::Thread
{
public:
    Client (std::unique_ptr<juce::StreamingSocket> s, Bridge& b, std::function<void (const juce::String&)> l)
        : Thread ("cliente"), ws (std::move (s)), bridge (b), log (std::move (l)) { startThread (Priority::high); }
    ~Client() override { ws.close(); stopThread (3000); }
    bool finished() const { return done; }

    void run() override
    {
        juce::String origin;
        if (! ws.handshake (origin)) { if (origin.isNotEmpty()) log (U8("Conexión rechazada desde ") + origin); done = true; return; }
        juce::MemoryBlock msg;
        auto send = [this] (const juce::var& v) { ws.sendText (juce::JSON::toString (v, true)); };
        while (! threadShouldExit())
        {
            const int type = ws.read (msg);
            if (type < 0) break;
            if (type == 2) { if (bridge.processPacket (msg)) ws.sendBinary (msg.getData(), msg.getSize()); continue; }
            const auto v = juce::JSON::parse (msg.toString());
            const auto r = bridge.handle (v, send);
            if (! r.isVoid()) send (r);
        }
        done = true;
    }

private:
    WsConnection ws;
    Bridge& bridge;
    std::function<void (const juce::String&)> log;
    std::atomic<bool> done { false };
};

class Server final : public juce::Thread
{
public:
    Server (int p, Bridge& b, std::function<void (const juce::String&)> l) : Thread ("servidor"), port (p), bridge (b), log (std::move (l)) {}
    ~Server() override { signalThreadShouldExit(); listener.close(); stopThread (3000); clients.clear(); }
    bool start() { if (! listener.createListener (port, "127.0.0.1")) return false; startThread(); return true; }

    void run() override
    {
        while (! threadShouldExit())
        {
            std::unique_ptr<juce::StreamingSocket> s (listener.waitForNextConnection());
            if (s == nullptr) continue;
            const juce::ScopedLock sl (clientsLock);
            for (int i = clients.size(); --i >= 0;) if (clients[i]->finished()) clients.remove (i);
            clients.add (new Client (std::move (s), bridge, log));
        }
    }

private:
    int port;
    Bridge& bridge;
    std::function<void (const juce::String&)> log;
    juce::StreamingSocket listener;
    juce::CriticalSection clientsLock;
    juce::OwnedArray<Client> clients;
};

class MainWindow final : public juce::DocumentWindow
{
public:
    MainWindow() : DocumentWindow (U8("FusiónDJ · Puente VST"), juce::Colour (0xff0b0d12), DocumentWindow::allButtons)
    {
        text.setMultiLine (true); text.setReadOnly (true); text.setCaretVisible (false);
        text.setColour (juce::TextEditor::backgroundColourId, juce::Colour (0xff151922));
        text.setColour (juce::TextEditor::textColourId, juce::Colour (0xffe7ecf5));
        text.setFont (juce::FontOptions (14.0f));
        setUsingNativeTitleBar (true);
        setContentNonOwned (&text, false);
        centreWithSize (560, 300);
        setResizable (true, false);
        setVisible (true);
    }
    void closeButtonPressed() override { juce::JUCEApplication::getInstance()->systemRequestedQuit(); }
    void add (const juce::String& line) { text.moveCaretToEnd(); text.insertTextAtCaret (juce::Time::getCurrentTime().toString (false, true, true, true) + "  " + line + "\n"); }
private:
    juce::TextEditor text;
};
} // namespace fusion

class PuenteApp final : public juce::JUCEApplication
{
public:
    const juce::String getApplicationName() override { return "FusionDJ Puente VST"; }
    const juce::String getApplicationVersion() override { return JUCE_APPLICATION_VERSION_STRING; }
    bool moreThanOneInstanceAllowed() override { return false; }

    void initialise (const juce::String& cmd) override
    {
        auto args = juce::StringArray::fromTokens (cmd, true);
        int port = 47800;
        juce::StringArray folders;
        bool integrated = false;
        for (int i = 0; i < args.size(); ++i)
        {
            const auto a = args[i].unquoted();
            if (a == "--puerto" && i + 1 < args.size()) port = args[++i].unquoted().getIntValue();
            else if (a == "--carpeta" && i + 1 < args.size()) folders.add (args[++i].unquoted());
            else if (a == "--integrado") integrated = true;
        }
        window = std::make_unique<fusion::MainWindow>();
        auto log = [w = juce::Component::SafePointer<fusion::MainWindow> (window.get())] (const juce::String& s)
        {
            juce::MessageManager::callAsync ([w, s] { if (w != nullptr) w->add (s); });
            DBG (s);
        };
        bridge = std::make_unique<fusion::Bridge> (folders);
        bridge->log = log;
        server = std::make_unique<fusion::Server> (port, *bridge, log);
        if (server->start())
            window->add (U8("Listo. FusiónDJ se conecta en ws://127.0.0.1:") + juce::String (port) + U8(" · deja esta ventana abierta mientras pinchas."));
        else
            window->add ("No se pudo abrir el puerto " + juce::String (port) + U8(" (¿ya hay otro puente abierto?)"));
        if (integrated) window->setMinimised (true);
        std::cout << "FUSION_PUENTE_LISTO " << port << std::endl;
    }

    void shutdown() override { server = nullptr; if (bridge) bridge->closeAll(); bridge = nullptr; window = nullptr; }
    void systemRequestedQuit() override { quit(); }
    void anotherInstanceStarted (const juce::String&) override { if (window) window->toFront (true); }

private:
    std::unique_ptr<fusion::MainWindow> window;
    std::unique_ptr<fusion::Bridge> bridge;
    std::unique_ptr<fusion::Server> server;
};

START_JUCE_APPLICATION (PuenteApp)
