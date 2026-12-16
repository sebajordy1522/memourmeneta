// VST3 de prueba para el puente de FusiónDJ: salida = entrada × Ganancia
#include <juce_audio_utils/juce_audio_utils.h>

class Ganancia final : public juce::AudioProcessor
{
public:
    Ganancia() : AudioProcessor (BusesProperties().withInput ("Entrada", juce::AudioChannelSet::stereo())
                                                  .withOutput ("Salida", juce::AudioChannelSet::stereo()))
    {
        addParameter (gain = new juce::AudioParameterFloat (juce::ParameterID { "ganancia", 1 }, "Ganancia", 0.0f, 1.0f, 0.5f));
    }
    const juce::String getName() const override { return "Fusion Ganancia Prueba"; }
    void prepareToPlay (double, int) override {}
    void releaseResources() override {}
    bool isBusesLayoutSupported (const BusesLayout& l) const override { return l.getMainOutputChannelSet() == l.getMainInputChannelSet(); }
    void processBlock (juce::AudioBuffer<float>& b, juce::MidiBuffer&) override { b.applyGain (gain->get()); }
    juce::AudioProcessorEditor* createEditor() override { return new juce::GenericAudioProcessorEditor (*this); }
    bool hasEditor() const override { return true; }
    bool acceptsMidi() const override { return false; }
    bool producesMidi() const override { return false; }
    double getTailLengthSeconds() const override { return 0; }
    int getNumPrograms() override { return 1; }
    int getCurrentProgram() override { return 0; }
    void setCurrentProgram (int) override {}
    const juce::String getProgramName (int) override { return {}; }
    void changeProgramName (int, const juce::String&) override {}
    void getStateInformation (juce::MemoryBlock& d) override { juce::MemoryOutputStream (d, false).writeFloat (gain->get()); }
    void setStateInformation (const void* d, int n) override { if (n >= 4) *gain = juce::MemoryInputStream (d, (size_t) n, false).readFloat(); }
private:
    juce::AudioParameterFloat* gain;
};

juce::AudioProcessor* JUCE_CALLTYPE createPluginFilter() { return new Ganancia(); }
