import os
import sys
import http.server
import socketserver
import webbrowser
import threading
import time

PORT = 5000
DIRECTORY = os.path.dirname(os.path.abspath(__file__))

class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=DIRECTORY, **kwargs)

def start_server():
    # Permitir reuso do endereço da porta para evitar erro de endereço em uso
    socketserver.TCPServer.allow_reuse_address = True
    try:
        with socketserver.TCPServer(("", PORT), Handler) as httpd:
            print(f"\n[GNS DEMO] Servidor ativo e escutando na porta {PORT}!")
            httpd.serve_forever()
    except Exception as e:
        print(f"\n[GNS DEMO] Erro ao iniciar servidor: {e}")

if __name__ == "__main__":
    print("""\033[1;35m
  ██████╗ ██╗  ██╗ ██████╗ ███████╗████████╗
 ██╔════╝ ██║  ██║██╔═══██╗██╔════╝╚══██╔══╝
 ██║  ███╗███████║██║   ██║███████╗   ██║   
 ██║   ██║██╔══██║██║   ██║╚════██║   ██║   
 ╚██████╔╝██║  ██║╚██████╔╝███████║   ██║   
  ╚═════╝ ╚═╝  ╚═╝ ╚═════╝ ╚══════╝   ╚═╝   
  GHOST NAS SYSTEM — INTERFACE WEB DEMO \033[0m
    """)
    print(f"\033[1;36m[+] Pasta de trabalho:\033[0m {DIRECTORY}")
    print(f"\033[1;36m[+] URL de Acesso:\033[0m http://localhost:{PORT}/demo/demo.html")
    
    # Inicia o servidor em uma thread separada (background)
    server_thread = threading.Thread(target=start_server, daemon=True)
    server_thread.start()
    
    # Aguarda o servidor subir e abre o navegador padrão
    time.sleep(1.5)
    print("\033[1;32m[+] Abrindo a interface web no seu navegador...\033[0m")
    webbrowser.open(f"http://localhost:{PORT}/demo/demo.html")
    
    print("\n\033[1;33m[*] Pressione CTRL+C para fechar o servidor de demonstração...\033[0m")
    try:
        while True:
            time.sleep(1)
    except KeyboardInterrupt:
        print("\n\033[1;31m[!] Servidor de demonstração encerrado. Até logo!\033[0m")
        sys.exit(0)
