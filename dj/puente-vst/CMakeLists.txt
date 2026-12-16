# FusiónDJ · Puente VST3/AU (JUCE 8)
# Compilar:
#   cmake -B build -DCMAKE_BUILD_TYPE=Release
#   cmake --build build --config Release
# JUCE se descarga solo (o usa uno local con -DJUCE_DIR=/ruta/a/JUCE).
# -DFUSION_PLUGIN_PRUEBA=ON compila además un VST3 de prueba (ganancia) para las pruebas automáticas.
cmake_minimum_required(VERSION 3.22)
project(FusionVSTBridge VERSION 1.0.0 LANGUAGES C CXX)
set(CMAKE_CXX_STANDARD 17)
set(CMAKE_OSX_DEPLOYMENT_TARGET "10.13" CACHE STRING "")

option(FUSION_PLUGIN_PRUEBA "Compilar el VST3 de prueba" OFF)
set(JUCE_DIR "" CACHE PATH "Carpeta de JUCE ya descargada (opcional)")

if(JUCE_DIR)
  add_subdirectory(${JUCE_DIR} juce)
else()
  include(FetchContent)
  FetchContent_Declare(JUCE GIT_REPOSITORY https://github.com/juce-framework/JUCE.git GIT_TAG 8.0.10 GIT_SHALLOW TRUE)
  FetchContent_MakeAvailable(JUCE)
endif()

juce_add_gui_app(FusionVSTBridge
  PRODUCT_NAME "FusionDJ Puente VST"
  COMPANY_NAME "FusionDJ"
  BUNDLE_ID cl.fusiondj.puentevst
  ICON_BIG ${CMAKE_CURRENT_SOURCE_DIR}/../escritorio/build/icon.png
  PLUGINHOST_AU TRUE)   # en Mac también carga plugins Audio Unit

target_sources(FusionVSTBridge PRIVATE Source/Main.cpp Source/Bridge.cpp Source/WebSocket.cpp)
target_compile_definitions(FusionVSTBridge PRIVATE
  JUCE_PLUGINHOST_VST3=1
  JUCE_WEB_BROWSER=0
  JUCE_USE_CURL=0
  JUCE_APPLICATION_NAME_STRING="$<TARGET_PROPERTY:FusionVSTBridge,JUCE_PRODUCT_NAME>"
  JUCE_APPLICATION_VERSION_STRING="$<TARGET_PROPERTY:FusionVSTBridge,JUCE_VERSION>")
target_link_libraries(FusionVSTBridge PRIVATE
  juce::juce_audio_utils juce::juce_audio_processors juce::juce_gui_basics
  PUBLIC juce::juce_recommended_config_flags juce::juce_recommended_warning_flags)

if(FUSION_PLUGIN_PRUEBA)
  add_subdirectory(prueba-plugin)
endif()
