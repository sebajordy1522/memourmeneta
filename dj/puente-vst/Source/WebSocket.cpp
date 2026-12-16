#include "WebSocket.h"

namespace fusion
{
//==============================================================================
// SHA-1 (solo para el saludo de WebSocket: Sec-WebSocket-Accept)
static void sha1 (const uint8_t* msg, size_t len, uint8_t out[20])
{
    uint32_t h[5] = { 0x67452301, 0xEFCDAB89, 0x98BADCFE, 0x10325476, 0xC3D2E1F0 };
    std::vector<uint8_t> m (msg, msg + len);
    m.push_back (0x80);
    while (m.size() % 64 != 56) m.push_back (0);
    const uint64_t bits = (uint64_t) len * 8;
    for (int i = 7; i >= 0; --i) m.push_back ((uint8_t) (bits >> (i * 8)));
    auto rol = [] (uint32_t x, int n) { return (x << n) | (x >> (32 - n)); };
    for (size_t off = 0; off < m.size(); off += 64)
    {
        uint32_t w[80];
        for (int i = 0; i < 16; ++i)
            w[i] = (uint32_t) m[off + 4 * i] << 24 | (uint32_t) m[off + 4 * i + 1] << 16 | (uint32_t) m[off + 4 * i + 2] << 8 | m[off + 4 * i + 3];
        for (int i = 16; i < 80; ++i) w[i] = rol (w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16], 1);
        uint32_t a = h[0], b = h[1], c = h[2], d = h[3], e = h[4];
        for (int i = 0; i < 80; ++i)
        {
            uint32_t f, k;
            if (i < 20)      { f = (b & c) | (~b & d);           k = 0x5A827999; }
            else if (i < 40) { f = b ^ c ^ d;                    k = 0x6ED9EBA1; }
            else if (i < 60) { f = (b & c) | (b & d) | (c & d);  k = 0x8F1BBCDC; }
            else             { f = b ^ c ^ d;                    k = 0xCA62C1D6; }
            const uint32_t t = rol (a, 5) + f + e + k + w[i];
            e = d; d = c; c = rol (b, 30); b = a; a = t;
        }
        h[0] += a; h[1] += b; h[2] += c; h[3] += d; h[4] += e;
    }
    for (int i = 0; i < 5; ++i)
        for (int j = 0; j < 4; ++j) out[i * 4 + j] = (uint8_t) (h[i] >> (24 - 8 * j));
}

juce::String sha1Base64 (const juce::String& text)
{
    const auto utf8 = text.toStdString();
    uint8_t d[20];
    sha1 ((const uint8_t*) utf8.data(), utf8.size(), d);
    return juce::Base64::toBase64 (d, 20);
}

//==============================================================================
bool WsConnection::originAllowed (const juce::String& origin)
{
    // Sin Origin: un programa local (no un navegador). «null»: index.html abierto como archivo.
    if (origin.isEmpty() || origin == "null" || origin == "app://fusiondj") return true;
    for (auto host : { "http://localhost", "http://127.0.0.1", "https://localhost", "https://127.0.0.1" })
        if (origin == host || origin.startsWith (juce::String (host) + ":")) return true;
    return false;
}

bool WsConnection::readExactly (void* dest, int n)
{
    auto* p = static_cast<char*> (dest);
    while (n > 0)
    {
        const int r = socket->read (p, n, true);
        if (r <= 0) return false;
        p += r; n -= r;
    }
    return true;
}

bool WsConnection::handshake (juce::String& originOut)
{
    juce::MemoryOutputStream req;
    char ch;
    while (req.getDataSize() < 16384)
    {
        if (! readExactly (&ch, 1)) return false;
        req.writeByte (ch);
        const auto s = req.getDataSize();
        if (s >= 4 && memcmp (static_cast<const char*> (req.getData()) + s - 4, "\r\n\r\n", 4) == 0) break;
    }
    juce::String key, upgrade;
    for (auto line : juce::StringArray::fromLines (req.toString()))
    {
        const auto name = line.upToFirstOccurrenceOf (":", false, false).trim().toLowerCase();
        const auto value = line.fromFirstOccurrenceOf (":", false, false).trim();
        if (name == "sec-websocket-key") key = value;
        else if (name == "origin") originOut = value;
        else if (name == "upgrade") upgrade = value.toLowerCase();
    }
    if (key.isEmpty() || upgrade != "websocket" || ! originAllowed (originOut))
    {
        const juce::String no = "HTTP/1.1 403 Forbidden\r\nContent-Length: 0\r\nConnection: close\r\n\r\n";
        socket->write (no.toRawUTF8(), (int) no.getNumBytesAsUTF8());
        return false;
    }
    const auto accept = sha1Base64 (key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11");
    const juce::String ok = "HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: " + accept + "\r\n\r\n";
    return socket->write (ok.toRawUTF8(), (int) ok.getNumBytesAsUTF8()) > 0;
}

int WsConnection::read (juce::MemoryBlock& payload)
{
    payload.reset();
    int messageType = 0;
    for (;;)
    {
        uint8_t h[2];
        if (! readExactly (h, 2)) return -1;
        const bool fin = (h[0] & 0x80) != 0;
        const int opcode = h[0] & 0x0f;
        const bool masked = (h[1] & 0x80) != 0;
        uint64_t len = h[1] & 0x7f;
        if (len == 126) { uint8_t e[2]; if (! readExactly (e, 2)) return -1; len = (uint64_t) e[0] << 8 | e[1]; }
        else if (len == 127) { uint8_t e[8]; if (! readExactly (e, 8)) return -1; len = 0; for (int i = 0; i < 8; ++i) len = len << 8 | e[i]; }
        if (len > (64u << 20)) return -1;
        uint8_t mask[4] = {};
        if (masked && ! readExactly (mask, 4)) return -1;
        juce::MemoryBlock part ((size_t) len);
        if (len > 0 && ! readExactly (part.getData(), (int) len)) return -1;
        if (masked) { auto* d = static_cast<uint8_t*> (part.getData()); for (uint64_t i = 0; i < len; ++i) d[i] ^= mask[i & 3]; }

        if (opcode == 8) { sendFrame (8, nullptr, 0); return -1; }          // cierre
        if (opcode == 9) { sendFrame (10, part.getData(), part.getSize()); continue; } // ping → pong
        if (opcode == 10) continue;
        if (opcode == 1 || opcode == 2) messageType = opcode;
        payload.append (part.getData(), part.getSize());
        if (fin && messageType != 0) return messageType;
    }
}

bool WsConnection::sendFrame (int opcode, const void* data, size_t size)
{
    const juce::ScopedLock sl (writeLock);
    uint8_t h[10];
    int n = 2;
    h[0] = (uint8_t) (0x80 | opcode);
    if (size < 126) h[1] = (uint8_t) size;
    else if (size < 65536) { h[1] = 126; h[2] = (uint8_t) (size >> 8); h[3] = (uint8_t) size; n = 4; }
    else { h[1] = 127; for (int i = 0; i < 8; ++i) h[2 + i] = (uint8_t) ((uint64_t) size >> (56 - 8 * i)); n = 10; }
    if (socket->write (h, n) != n) return false;
    return size == 0 || socket->write (data, (int) size) == (int) size;
}

bool WsConnection::sendText (const juce::String& text) { return sendFrame (1, text.toRawUTF8(), text.getNumBytesAsUTF8()); }
bool WsConnection::sendBinary (const void* data, size_t size) { return sendFrame (2, data, size); }
void WsConnection::close() { socket->close(); }
} // namespace fusion
