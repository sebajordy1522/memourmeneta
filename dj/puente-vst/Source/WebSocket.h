// Servidor WebSocket mínimo (RFC 6455) sobre juce::StreamingSocket, solo en 127.0.0.1.
#pragma once
#include <juce_core/juce_core.h>

// texto con tildes: los literales de C++ van en UTF-8
#define U8(x) juce::String (juce::CharPointer_UTF8 (x))

namespace fusion
{
struct WsConnection
{
    explicit WsConnection (std::unique_ptr<juce::StreamingSocket> s) : socket (std::move (s)) {}

    // Lee la petición HTTP y contesta el saludo. Devuelve false si no es un WebSocket o el origen no está permitido.
    bool handshake (juce::String& originOut);
    // Lee un mensaje completo (une fragmentos). Devuelve el tipo (1 texto, 2 binario) o -1 si se cerró.
    int read (juce::MemoryBlock& payload);
    bool sendText (const juce::String& text);
    bool sendBinary (const void* data, size_t size);
    void close();

    static bool originAllowed (const juce::String& origin);

private:
    bool readExactly (void* dest, int n);
    bool sendFrame (int opcode, const void* data, size_t size);

    std::unique_ptr<juce::StreamingSocket> socket;
    juce::CriticalSection writeLock;
};

juce::String sha1Base64 (const juce::String& text);
} // namespace fusion
