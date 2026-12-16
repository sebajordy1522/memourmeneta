// Anfitrión de plugins: busca VST3/AU, los carga en «ranuras», procesa el audio que llega y abre sus ventanas.
#pragma once
#include <juce_audio_utils/juce_audio_utils.h>
#include "WebSocket.h"

namespace fusion
{
class Bridge
{
public:
    explicit Bridge (juce::StringArray extraFolders);
    ~Bridge();

    std::function<void (const juce::String&)> log;   // mensajes para la ventana

    // Responde a un mensaje de texto (JSON). «send» manda mensajes intermedios (progreso de la búsqueda).
    juce::var handle (const juce::var& msg, const std::function<void (const juce::var&)>& send);
    // Audio: [u32 ranura][u32 muestras][float izq × n][float der × n]; se procesa en el sitio.
    bool processPacket (juce::MemoryBlock& packet);

    juce::var pluginList() const;
    void scan (const std::function<void (float, const juce::String&)>& progress);
    void closeAll();
    int numLoaded() const;

private:
    struct Slot;
    std::shared_ptr<Slot> getSlot (int id) const;
    juce::var load (const juce::String& id, double sampleRate, int block, juce::String& error);
    void unload (int id);
    void openEditor (int id, const juce::String& title);

    juce::AudioPluginFormatManager formats;
    juce::KnownPluginList known;
    juce::StringArray extraFolders;
    juce::File cacheFile, deadMansPedal;
    mutable juce::CriticalSection lock;
    std::map<int, std::shared_ptr<Slot>> slots;
    int nextSlot = 1;
};
} // namespace fusion
