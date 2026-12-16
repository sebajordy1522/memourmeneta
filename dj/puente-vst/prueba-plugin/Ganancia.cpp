// VST3 de prueba para el puente de FusiónDJ: salida = entrada × Ganancia, con Balance entre izquierda y derecha
#include <juce_audio_utils/juce_audio_utils.h>

class Ganancia final : public juce::AudioProcessor
{
public:
    Ganancia() : AudioProcessor (BusesProperties().withInput ("Entrada", juce::AudioChannelSet::stereo())
                                                  .withOutput ("Salida", juce::AudioChannelSet::stereo()))
    {
        addParameter (gain = new juce::AudioParameterFloat (juce::ParameterID { "ganancia", 1 }, "Ganancia", 0.0f, 1.0f, 0.5f));
        addParameter (balance = new juce::AudioParameterFloat (juce::ParameterID { "balance", 1 }, "Balance", 0.0f, 1.0f, 0.5f));
    }
    const juce::String getName() const override { return "Fusion Ganancia Prueba"; }
    void prepareToPlay (double, int) override {}
    void releaseResources() override {}
    bool isBusesLayoutSupported (const BusesLayout& l) const override { return l.getMainOutputChannelSet() == l.getMainInputChannelSet(); }
    void processBlock (juce::AudioBuffer<float>& b, juce::MidiBuffer&) override
    {
        const float g = gain->get(), bal = balance->get();
        b.applyGain (0, 0, b.getNumSamples(), g * juce::jmin (1.0f, 2.0f * (1.0f - bal)));
        if (b.getNumChannels() > 1) b.applyGain (1, 0, b.getNumSamples(), g * juce::jmin (1.0f, 2.0f * bal));
    }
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
    void getStateInformation (juce::MemoryBlock& d) override { juce::MemoryOutputStream o (d, false); o.writeFloat (gain->get()); o.writeFloat (balance->get()); }
    void setStateInformation (const void* d, int n) override
    {
        juce::MemoryInputStream in (d, (size_t) n, false);
        if (n >= 4) *gain = in.readFloat();
        if (n >= 8) *balance = in.readFloat();
    }
private:
    juce::AudioParameterFloat* gain;
    juce::AudioParameterFloat* balance;
};

juce::AudioProcessor* JUCE_CALLTYPE createPluginFilter() { return new Ganancia(); }
