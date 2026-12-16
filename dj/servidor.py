"""Servidor local para FusiónDJ.

Activa el aislamiento entre orígenes (cabeceras COOP/COEP), que permite que la
separación de stems use varios núcleos del procesador (mucho más rápida).
Uso:  python3 servidor.py   y abre  http://localhost:8000
"""
import http.server, sys
class H(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cross-Origin-Opener-Policy', 'same-origin')
        self.send_header('Cross-Origin-Embedder-Policy', 'credentialless')
        self.send_header('Cache-Control', 'no-cache')
        super().end_headers()
H.extensions_map.update({'.mjs': 'text/javascript', '.js': 'text/javascript', '.wasm': 'application/wasm'})
port = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
print(f'FusiónDJ en http://localhost:{port}  (Ctrl+C para parar)')
http.server.ThreadingHTTPServer(('', port), H).serve_forever()
