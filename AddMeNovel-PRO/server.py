import http.server
import socketserver
import json
import urllib.request
import urllib.parse
import urllib.error
import re
import os
import socket
import time
from concurrent.futures import ThreadPoolExecutor

PORT = 8888

class NovelAudioHandler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type')
        self.send_header('Cache-Control', 'no-cache, no-store, must-revalidate')
        self.send_header('Connection', 'keep-alive')
        super().end_headers()

    def do_OPTIONS(self):
        self.send_response(200, "ok")
        self.send_header('Content-Length', '0')  # Required: tells client body is empty (prevents hang)
        self.end_headers()

    def do_POST(self):
        if self.path == '/api/tts':
            self.handle_tts()
        elif self.path == '/api/translate':
            self.handle_translate()
        else:
            self.send_error(404, "Endpoint not found")

    def handle_translate(self):
        socket.setdefaulttimeout(6.0)
        content_length = int(self.headers.get('Content-Length', 0))
        post_data = self.rfile.read(content_length)
        
        try:
            req_data = json.loads(post_data.decode('utf-8'))
            text = req_data.get('text', '')
            src_lang = req_data.get('src', 'auto')
            tgt_lang = req_data.get('tgt', 'th')

            translated_text = self.translate_text(text, src_lang, tgt_lang)
            
            self.send_response(200)
            self.send_header('Content-Type', 'application/json; charset=utf-8')
            self.end_headers()
            self.wfile.write(json.dumps({'translatedText': translated_text}, ensure_ascii=False).encode('utf-8'))
        except Exception as e:
            print("Translation Error:", e)
            self.send_response(500)
            self.end_headers()

    def translate_text(self, text, src, tgt):
        if not text or not text.strip():
            return ""

        has_thai_characters = bool(re.search(r'[\u0e00-\u0e7f]', text))
        if tgt == 'th' and (src == 'th' or has_thai_characters):
            return text

        if src == tgt:
            return text

        chunk_size = 750
        chunks = [text[i:i+chunk_size] for i in range(0, len(text), chunk_size)]
        print(f"Translating {len(chunks)} English chunks to Thai...")

        def fetch_trans_chunk(chunk):
            if not chunk or not chunk.strip():
                return ""
            encoded_chunk = urllib.parse.quote(chunk)
            url = f"https://translate.googleapis.com/translate_a/single?client=gtx&sl={src}&tl={tgt}&dt=t&q={encoded_chunk}"
            req = urllib.request.Request(url, headers={
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36'
            })
            for attempt in range(2):
                try:
                    with urllib.request.urlopen(req, timeout=2.5) as response:
                        data = json.loads(response.read().decode('utf-8'))
                        if data and data[0]:
                            return "".join([item[0] for item in data[0] if item and item[0]])
                except Exception as err:
                    time.sleep(0.1)
            return chunk

        with ThreadPoolExecutor(max_workers=15) as executor:
            translated_chunks = list(executor.map(fetch_trans_chunk, chunks))

        translated_result = "\n".join(translated_chunks)
        print(f"Translation completed for {len(translated_result)} Thai chars!")
        return translated_result

    def fetch_single_tts(self, args):
        index, chunk, lang = args
        if not chunk or not chunk.strip():
            return (index, b"")
        
        text_clean = chunk.strip()
        encoded_chunk = urllib.parse.quote(text_clean)
        tts_url = f"https://translate.google.com/translate_tts?ie=UTF-8&tl={lang}&client=tw-ob&q={encoded_chunk}"
        req = urllib.request.Request(tts_url, headers={
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36'
        })

        for attempt in range(2):
            try:
                with urllib.request.urlopen(req, timeout=3.5) as resp:
                    data = resp.read()
                    if len(data) > 100:
                        return (index, data)
            except Exception as err:
                time.sleep(0.1)

        return (index, b"")

    def handle_tts(self):
        socket.setdefaulttimeout(8.0)
        content_length = int(self.headers.get('Content-Length', 0))
        post_data = self.rfile.read(content_length)

        try:
            req_data = json.loads(post_data.decode('utf-8'))
            text = req_data.get('text', '')
            lang = req_data.get('lang', 'th')

            # Clean excessive whitespace before TTS processing
            text = re.sub(r'[ \t]+', ' ', text)          # Multiple spaces/tabs → single space
            text = re.sub(r'\n\s*\n+', '\n', text)        # Multiple blank lines → single newline
            text = re.sub(r'---+', '', text)              # Remove separator lines (---)
            text = '\n'.join(line.strip() for line in text.split('\n') if line.strip())

            sentences = re.split(r'(?<=[.!?\n\s])', text)
            chunks = []
            curr = ""
            for s in sentences:
                if len(curr) + len(s) > 140 and curr:
                    chunks.append(curr.strip())
                    curr = s
                else:
                    curr += s
            if curr.strip():
                chunks.append(curr.strip())

            # Filter out empty/whitespace-only chunks
            chunks = [c for c in chunks if c and len(c.strip()) > 0]

            if not chunks:
                chunks = [text[:140]]

            indexed_chunks = [(i, chunk, lang) for i, chunk in enumerate(chunks)]
            print(f"Synthesizing {len(indexed_chunks)} TTS chunks for {len(text)} characters...")

            with ThreadPoolExecutor(max_workers=20) as executor:
                results = list(executor.map(self.fetch_single_tts, indexed_chunks))

            results.sort(key=lambda x: x[0])

            combined_mp3_bytes = bytearray()
            for idx, data in results:
                if data:
                    combined_mp3_bytes.extend(data)

            print(f"Generated Total MP3 Bytes: {len(combined_mp3_bytes)} for {len(chunks)} chunks.")

            self.send_response(200)
            self.send_header('Content-Type', 'audio/mpeg')
            self.send_header('Content-Length', str(len(combined_mp3_bytes)))
            self.send_header('Content-Disposition', 'attachment; filename="AddMeNovel_Thai_Audio.mp3"')
            self.end_headers()
            self.wfile.write(combined_mp3_bytes)

        except Exception as e:
            print("TTS Error:", e)
            self.send_response(500)
            self.end_headers()

class ThreadingTCPServer(socketserver.ThreadingMixIn, socketserver.TCPServer):
    daemon_threads = True

if __name__ == '__main__':
    os.chdir(os.path.dirname(os.path.abspath(__file__)))
    try:
        httpd = ThreadingTCPServer(("", PORT), NovelAudioHandler)
    except Exception as e:
        print("Could not start server (maybe already running?):", e)
        exit(1)
        
    try:
        with open("server.pid", "w") as f:
            f.write(str(os.getpid()))
    except Exception:
        pass
        
    print(f"AddMeNovel Server running at http://localhost:{PORT}")
    httpd.serve_forever()
