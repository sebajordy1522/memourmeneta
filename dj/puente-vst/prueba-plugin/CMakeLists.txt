# VST3 mínimo para probar el puente: multiplica el audio por el parámetro «Ganancia» (0,5 por defecto)
juce_add_plugin(FusionGananciaPrueba
  PRODUCT_NAME "Fusion Ganancia Prueba"
  COMPANY_NAME "FusionDJ"
  PLUGIN_MANUFACTURER_CODE Fsdj
  PLUGIN_CODE Fgan
  FORMATS VST3
  IS_SYNTH FALSE NEEDS_MIDI_INPUT FALSE
  COPY_PLUGIN_AFTER_BUILD FALSE)
target_sources(FusionGananciaPrueba PRIVATE Ganancia.cpp)
target_compile_definitions(FusionGananciaPrueba PUBLIC JUCE_WEB_BROWSER=0 JUCE_USE_CURL=0 JUCE_VST3_CAN_REPLACE_VST2=0)
target_link_libraries(FusionGananciaPrueba PRIVATE juce::juce_audio_utils PUBLIC juce::juce_recommended_config_flags)
