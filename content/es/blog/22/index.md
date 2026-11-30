---
title: "Audio bidireccional en una Xiaomi Xiaofang iSC5 con fang-hacks y Frigate"
short: "La Xiaofang clásica es Sonix, no una Dafang. Baja el firmware, sirve RTSP con fang-hacks y haz que Frigate 0.18 hable sin activar el exec arbitrario."
tags:
  - Frigate
  - go2rtc
  - RTSP
  - Domótica
  - Xiaomi
  - Linux
created: 2026-11-30 18:00
updated: 2026-11-30 18:00
image: ./cover.jpg
---

# Que una Xiaofang conteste

La Xiaomi Xiaofang blanca y pequeña (modelo iSC5, `isa.camera.isc5`) puede ser una cámara RTSP local y puede sacar sonido por su altavoz. El camino es [fang-hacks](https://github.com/samtap/fang-hacks) en el Sonix SN98600, más un proxy RTSP pequeño delante de go2rtc. Es otra cámara distinta de las Yi y Tuya de la [guía anterior de audio bidireccional](/es/blog/21).

> Este SoC es Sonix. El procedimiento Dafang (Ingenic, `cfw.bin` renombrado a `demo.bin`, RTSP en el puerto 8554, flasheo con el botón SETUP) puede dejar inservible una iSC5. SETUP solo vale para el emparejado de stock y para la bajada oficial de Sonix de más abajo.

Frigate enseña el botón del micrófono cuando se cumplen tres cosas a la vez:

1. El producer de go2rtc anuncia `audio, sendonly`.
2. La página va por HTTPS.
3. La vista en vivo es WebRTC. MSE no tiene micrófono.

El RTSP de fang-hacks no anuncia canal de vuelta. El proxy lo añade. El altavoz es un reproductor en userspace del issue [#305](https://github.com/samtap/fang-hacks/issues/305) de fang-hacks. El audio no necesita un parche de firmware.

## Qué necesitas

- Una Xiaofang iSC5 con un firmware que ejecute fang-hacks. La rama 3.2 no puede. La 3.0.3.56 sí.
- Una microSD con una FAT32 pequeña y una ext2. Los scripts van en LF de Unix.
- Un cargador de 5 V, mejor de 2 A. Un USB de PC no la sostiene. El micro-USB se sale con facilidad.
- Solo Wi-Fi de 2.4 GHz.
- Frigate 0.18 con el go2rtc que trae, servido por HTTPS.
- `IP_CAMARA` en los comandos de abajo es la dirección de la cámara en tu LAN.

El altavoz de este modelo es flojo. Un LED trasero parpadeando no siempre significa que esté fuera de la red. Se confirma por DHCP, ARP o HTTP. No hay pitido de arranque. Un pitido al meter la tarjeta significa que corrió `snx_autorun.sh`.

## Paso 1: fang-hacks en un firmware que lo ejecute

Baja la imagen de SD 0.2.0 desde las [releases de fang-hacks](https://github.com/samtap/fang-hacks/releases/tag/0.2.0). La FAT recibe `bootstrap/` y `snx_autorun.sh`. La ext2 recibe `data/`.

En la FAT, los archivos de Wi-Fi van sin salto de línea final:

```sh
printf '%s' 'TU_SSID' > .wifissid
printf '%s' 'TU_CLAVE' > .wifipasswd
```

En la config de fang-hacks, quédate en local:

```ini
HACKS_ENABLED=1
DISABLE_CLOUD=1
NETWORK_MODE=1
```

El firmware 3.2.x monta la tarjeta, escribe `SD can Insert` en el log y no ejecuta `snx_autorun.sh`. Ese log va en XOR 0x09. Si pone `3.2.2_112` (u otra 3.2.x), hay que bajar de versión antes de esperar RTSP.

La bajada oficial por SD está en la [wiki de fang-hacks](https://github.com/samtap/fang-hacks/wiki/HowTo:-Flash-original-Xiaomi-firmware-from-sdcard-%28factory-reset%29):

1. Descomprime `upd_isa.camera.isc5.bin.extracted` del firmware 3.0.3.56 en la FAT.
2. Renombra `0.elf` a `FIRMWARE_660R.bin`.
3. Mete la tarjeta, mantén SETUP y da corriente. El USB tiene que quedar firme. Un corte durante el flasheo puede brickearla. Se reinicia sola a los dos minutos.
4. Borra `FIRMWARE_660R.bin` cuando el RTSP ya funcione, para que un SETUP posterior no vuelva a flashear. Deja los `.cramfs` donde están.
5. El estado de fábrica hay que emparejarlo otra vez. Mantén SETUP y enseña un QR de Wi-Fi de fang-hacks.

La tarjeta entra en caliente. Enciende sin tarjeta, métela con la cámara ya en marcha, espera el pitido y vuelve a arrancar con la tarjeta dentro. Arrancar con la tarjeta ya puesta no copia el Wi-Fi. El README upstream dice esperar a que el LED azul deje de parpadear. En la unidad con la que se escribió esto, el LED siguió parpadeando cuando la cámara ya contestaba al ping, así que mira la red.

Abre `http://IP_CAMARA/cgi-bin/status` y aplica el hack una sola vez. Boa no responde a ese CGI hasta que `fang_hacks.sh` termina, y el script tira el Wi-Fi al reiniciar. Un timeout del cliente con el cuerpo vacío es normal. Espera a que la cámara vuelva. La página tiene que decir que el script ya está instalado. No lances un segundo Apply.

El RTSP es el codificador por hardware:

```sh
snx_rtsp_server -W 1920 -H 1080 -Q 10 -b 4096 -a
```

```text
rtsp://IP_CAMARA/unicast
```

Puerto 554. Conserva `-a`. Ese flag es el micrófono hacia el cliente. El SDP lleva H.264 en `track1` y `pcm_alaw` a 8 kHz en `track2`. No hay `a=sendonly`.

```sh
ffprobe -rtsp_transport tcp -i rtsp://IP_CAMARA/unicast
```

Con 1080p en marcha, este SoC andaba sobre una carga de 0.05 y unos 17 MB libres de 36 MB. El H.264 es por hardware. Un servidor RTSP por software no cabe. Un camino de audio de vuelta sí.

## Paso 2: vídeo en Frigate

Apunta go2rtc a la cámara. Frigate lee go2rtc, igual que con cualquier otra:

```yaml
go2rtc:
  streams:
    xiaofang:
      - rtsp://IP_CAMARA/unicast#tcp

cameras:
  xiaofang:
    enabled: true
    ffmpeg:
      inputs:
        - path: rtsp://127.0.0.1:8554/xiaofang
          roles:
            - detect
            - record
```

Deja la cámara activada. Un `enabled: false` que se quedó de cuando estaba apagada muestra 0 fps en Frigate aunque `ffprobe` siga viendo imagen.

## Paso 3: el altavoz, sin otro firmware

`snx_rtsp_server` no acepta audio de vuelta. El reproductor del [zip del #305](https://github.com/samtap/fang-hacks/files/1673257/snx_audio.zip) sí. `snx_audio_playback` es un ELF ARM de 32 bits. El archivo bueno pesa exactamente 30617 bytes y empieza por `\x7fELF`. Una copia corta o truncada no suena.

Cópialo a la ext2, por ejemplo a `/media/mmcblk0p2/data/usr/bin/snx_audio_playback`. El control de volumen viene con fang-hacks.

Abre el altavoz, pon el volumen y reproduce PCM desde un archivo o desde stdin:

```sh
gpio_ms1 -n 7 -m 1 -v 1
/media/mmcblk0p2/data/test/audio/snx_audio_vol_ctl -d spk -v 15
snx_audio_playback -d s16 -s 32k -f /tmp/test.wav
```

`-d s16 -s 32k` es 16 bits con signo, little-endian, mono, 32 kHz. Son 64000 bytes por segundo. Las guías que remuestrean este player a 16 kHz hablan de otro binario. Un archivo de dos segundos devolvió aquí `PLAY_RC:0` mientras `snx_rtsp_server -a` seguía mandando el RTP del micrófono. El baile de GPIO del issue #310 no hizo falta.

Un listener para después, guardado como `/media/mmcblk0p2/data/etc/scripts/22-speaker` (modo 755, LF), junto al resto de scripts numerados:

```sh
#!/bin/sh
# Raw speaker backchannel: s16le 32 kHz mono on TCP 11032.
if netstat -ltn 2>/dev/null | grep -q ':11032 '; then
  exit 0
fi
gpio_ms1 -n 7 -m 1 -v 1
/media/mmcblk0p2/data/test/audio/snx_audio_vol_ctl -d spk -v 15 >/dev/null 2>&1
/media/mmcblk0p2/data/usr/bin/tcpsvd -E 0.0.0.0 11032 \
  /media/mmcblk0p2/data/usr/bin/snx_audio_playback -d s16 -s 32k -f - \
  >/tmp/spk.log 2>&1 &
```

Quien se conecte y escriba PCM se oye. No hay clave. No reenvíes el puerto 11032. Un connect TCP despierta el reproductor, así que no sondees el puerto solo para ver si está abierto. Míralo con `netstat` en la cámara.

Este script de arranque se instaló y el listener se lanzó a mano. No está demostrado tras un reinicio de la cámara. Después del próximo corte, `netstat -ltn | grep 11032` en la cámara es la prueba. Si el puerto no sale, lanza el script una vez.

## Paso 4: por qué Frigate 0.18 no admite un backchannel exec

go2rtc puede enganchar el canal de vuelta con una fuente `exec:`. Frigate 0.18 borra las fuentes `exec:`, `echo:`, `expr:` y `${VAR}` al construir `/dev/shm/go2rtc.yaml`, salvo que esté puesto `GO2RTC_ALLOW_ARBITRARY_EXEC`. Ese interruptor es ejecución remota en el host de Frigate. Déjalo apagado, y más si la interfaz no tiene auth y el puerto 1984 está publicado.

Un wrapper que volvía a inyectar la línea `exec:` después de `create_config.py` tampoco pintó el botón. El producer salía sin `medias`, así que Frigate no dibujaba el micrófono. El codec por defecto de esa tubería es PCML a 16 kHz, que además es la frecuencia equivocada para este player.

La vista en vivo mira las `medias` del producer activo y enseña el botón solo si esa cadena contiene `audio, sendonly`. La lista de streams se cachea cerca de un minuto. Recarga la página cuando cambie el producer.

## Paso 5: un proxy RTSP local que añade la pista que falta

El proxy escucha en `127.0.0.1:8556` dentro del contenedor de Frigate. Reenvía la cámara y añade una pista al estilo ONVIF:

```text
m=audio 0 RTP/AVP 8
a=rtpmap:8 PCMA/8000
a=sendonly
a=control:track3
```

El `SETUP` de `track3` se contesta en local y no se manda a la cámara. El RTP de talk es G.711 a-law. Cada muestra decodificada se repite cuatro veces (de 8 kHz a 32 kHz) y se escribe en `tcp://IP_CAMARA:11032` con el ffmpeg del contenedor. En la imagen de Frigate 0.18 ese binario es `/usr/lib/ffmpeg/8.0/bin/ffmpeg`, y no está en el `PATH`. El RTP de vídeo se copia. El RTP se retiene hasta la respuesta de `PLAY`; si no, los bytes `$` del interleaved caen dentro de la línea de estado RTSP.

Reescribe solo el prefijo `rtsp://IP_CAMARA`. Sustituir la IP pelada también rompe la línea `o=` del SDP. Quita todos los `Content-Length` viejos y escribe uno nuevo después de la pista extra. El último header no siempre lleva CRLF final, y un regex que exija `\r\n` deja un largo duplicado.

Guárdalo como `/config/xiaofang_talk_proxy.py` (modo 755, LF). Cambia `CAMERA_IP`.

```python
#!/usr/bin/env python3
"""RTSP proxy for a Sonix Xiaofang (fang-hacks).

Forwards the camera stream and adds an ONVIF-style sendonly PCMA track.
Talk audio is resampled to s16le 32 kHz and sent to the speaker on TCP 11032.
Video packets are copied through. This process must stay up for that camera.

Change CAMERA_IP before use. Frigate 0.18 strips exec: sources, so this
proxy is what makes the live-view microphone appear.
"""
import queue
import re
import socket
import subprocess
import threading

CAMERA_IP = "192.168.1.50"
LISTEN = ("127.0.0.1", 8556)
CAMERA = (CAMERA_IP, 554)
PROXY_HOST = "127.0.0.1:8556"
CAMERA_HOST = CAMERA_IP
FFMPEG = "/usr/lib/ffmpeg/8.0/bin/ffmpeg"
SPEAKER = "tcp://%s:11032" % CAMERA_IP

_alaw = None


def alaw_table():
    global _alaw
    if _alaw is not None:
        return _alaw
    table = []
    for i in range(256):
        a = i ^ 0x55
        quant = a & 0x0F
        seg = (a & 0x70) >> 4
        if seg == 0:
            sample = (quant << 4) + 8
        else:
            sample = ((quant << 4) + 0x108) << (seg - 1)
        if not (a & 0x80):
            sample = -sample
        table.append(sample)
    _alaw = table
    return table


def rtp_payload(packet):
    if len(packet) < 12:
        return b""
    cc = packet[0] & 0x0F
    header = 12 + 4 * cc
    if packet[0] & 0x10:
        if len(packet) < header + 4:
            return b""
        ext = int.from_bytes(packet[header + 2 : header + 4], "big")
        header += 4 + ext * 4
    if len(packet) < header:
        return b""
    return packet[header:]


class Speaker:
    def __init__(self):
        self.proc = None
        self.lock = threading.Lock()
        self.table = alaw_table()
        self.chunks = queue.Queue(maxsize=25)
        self.alive = True
        self.thread = threading.Thread(target=self._run, daemon=True)
        self.thread.start()

    def write_alaw(self, payload):
        if not payload or not self.alive:
            return
        pcm = bytearray()
        table = self.table
        for byte in payload:
            sample = table[byte]
            pcm += sample.to_bytes(2, "little", signed=True) * 4
        try:
            self.chunks.put_nowait(bytes(pcm))
        except queue.Full:
            return

    def _run(self):
        while self.alive:
            try:
                pcm = self.chunks.get(timeout=0.5)
            except queue.Empty:
                continue
            with self.lock:
                proc = self._ensure()
                if proc is None:
                    continue
                try:
                    proc.stdin.write(pcm)
                    proc.stdin.flush()
                except (BrokenPipeError, OSError):
                    self._stop_locked()

    def _ensure(self):
        if self.proc is not None and self.proc.poll() is None:
            return self.proc
        self.proc = subprocess.Popen(
            [
                FFMPEG,
                "-hide_banner",
                "-loglevel",
                "error",
                "-fflags",
                "nobuffer",
                "-probesize",
                "32",
                "-analyzeduration",
                "0",
                "-f",
                "alaw",
                "-ar",
                "8000",
                "-ac",
                "1",
                "-i",
                "pipe:0",
                "-f",
                "s16le",
                "-ar",
                "32000",
                "-ac",
                "1",
                SPEAKER,
            ],
            stdin=subprocess.PIPE,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        return self.proc

    def _stop_locked(self):
        proc = self.proc
        self.proc = None
        if proc is None:
            return
        try:
            if proc.stdin:
                proc.stdin.close()
        except OSError:
            pass
        try:
            proc.wait(timeout=1)
        except subprocess.TimeoutExpired:
            proc.kill()

    def close(self):
        self.alive = False
        with self.lock:
            self._stop_locked()


def read_some(sock, buf):
    chunk = sock.recv(8192)
    if not chunk:
        raise ConnectionError("closed")
    return buf + chunk


def pop_item(sock, buf):
    while True:
        if not buf:
            buf = read_some(sock, buf)
            continue
        if buf[0:1] == b"$":
            if len(buf) < 4:
                buf = read_some(sock, buf)
                continue
            length = int.from_bytes(buf[2:4], "big")
            need = 4 + length
            while len(buf) < need:
                buf = read_some(sock, buf)
            packet = buf[1:need]
            return ("rtp", packet[0], packet[3:]), buf[need:]
        header_end = buf.find(b"\r\n\r\n")
        if header_end < 0:
            buf = read_some(sock, buf)
            continue
        header = buf[: header_end + 4]
        match = re.search(br"(?im)^content-length:\s*(\d+)\s*$", header)
        body_len = int(match.group(1)) if match else 0
        total = header_end + 4 + body_len
        while len(buf) < total:
            buf = read_some(sock, buf)
        return ("rtsp", buf[:total]), buf[total:]


def content_length(message):
    match = re.search(br"(?im)^content-length:\s*(\d+)\s*$", message)
    return int(match.group(1)) if match else 0


def rewrite_urls(blob):
    return blob.replace(
        b"rtsp://" + CAMERA_IP.encode(),
        b"rtsp://" + PROXY_HOST.encode(),
    )


def rewrite_response(message):
    head, _, body = message.partition(b"\r\n\r\n")
    lines = [rewrite_urls(line) for line in head.split(b"\r\n")]
    lines = [line for line in lines if not line.lower().startswith(b"content-length:")]
    if b"m=video" not in body and b"application/sdp" not in head.lower():
        text = b"\r\n".join(lines)
        if body:
            text += b"\r\n\r\n" + rewrite_urls(body)
        elif message.endswith(b"\r\n\r\n"):
            text += b"\r\n\r\n"
        return text, False
    body = rewrite_urls(body)
    if b"a=control:track3" not in body:
        extra = (
            b"m=audio 0 RTP/AVP 8\r\n"
            b"a=rtpmap:8 PCMA/8000\r\n"
            b"a=sendonly\r\n"
            b"a=control:track3\r\n"
        )
        if body and not body.endswith(b"\r\n"):
            body += b"\r\n"
        body += extra
    lines.append(b"Content-Length: " + str(len(body)).encode())
    return b"\r\n".join(lines) + b"\r\n\r\n" + body, True


def session_of(message):
    match = re.search(br"(?im)^session:\s*([^;\r\n]+)", message)
    return match.group(1).strip() if match else None


def local_setup(request, session):
    cseq = re.search(br"(?im)^cseq:\s*(\d+)", request)
    inter = re.search(br"interleaved=(\d+)-(\d+)", request, re.I)
    cseq_n = cseq.group(1) if cseq else b"1"
    if inter is None:
        transport = b"RTP/AVP/TCP;unicast;interleaved=4-5"
        channels = (4, 5)
    else:
        transport = b"RTP/AVP/TCP;unicast;interleaved=%s-%s" % (inter.group(1), inter.group(2))
        channels = (int(inter.group(1)), int(inter.group(2)))
    sid = session or b"xf-talk"
    response = (
        b"RTSP/1.0 200 OK\r\n"
        b"CSeq: " + cseq_n + b"\r\n"
        b"Session: " + sid + b"\r\n"
        b"Transport: " + transport + b"\r\n"
        b"\r\n"
    )
    return response, channels


def rewrite_request(message):
    return message.replace(PROXY_HOST.encode(), CAMERA_HOST.encode())


def is_track3(message):
    first = message.split(b"\r\n", 1)[0]
    return first.startswith(b"SETUP ") and b"track3" in first


def serve(client):
    upstream = socket.create_connection(CAMERA, timeout=8)
    client.setsockopt(socket.IPPROTO_TCP, socket.TCP_NODELAY, 1)
    upstream.setsockopt(socket.IPPROTO_TCP, socket.TCP_NODELAY, 1)
    client.settimeout(None)
    upstream.settimeout(None)
    speaker = Speaker()
    state = {
        "session": None,
        "back": set(),
        "lock": threading.Lock(),
        "hold_rtp": True,
        "held": [],
    }

    def send_client(data):
        with state["lock"]:
            client.sendall(data)

    def client_loop():
        buf = b""
        try:
            while True:
                item, buf = pop_item(client, buf)
                if item[0] == "rtp":
                    channel, payload = item[1], item[2]
                    if channel in state["back"]:
                        speaker.write_alaw(rtp_payload(payload))
                    else:
                        upstream.sendall(b"$" + bytes((channel,)) + len(payload).to_bytes(2, "big") + payload)
                    continue
                message = item[1]
                if is_track3(message):
                    response, channels = local_setup(message, state["session"])
                    state["back"].update(channels)
                    send_client(response)
                    continue
                if message.startswith(b"PLAY "):
                    state["hold_rtp"] = True
                upstream.sendall(rewrite_request(message))
        except (ConnectionError, OSError):
            pass
        finally:
            speaker.close()
            try:
                upstream.shutdown(socket.SHUT_RDWR)
            except OSError:
                pass

    def camera_loop():
        buf = b""
        try:
            while True:
                item, buf = pop_item(upstream, buf)
                if item[0] == "rtp":
                    if state["hold_rtp"]:
                        if len(state["held"]) < 200:
                            state["held"].append(item)
                        continue
                    channel, payload = item[1], item[2]
                    send_client(b"$" + bytes((channel,)) + len(payload).to_bytes(2, "big") + payload)
                    continue
                message = item[1]
                sid = session_of(message)
                if sid:
                    state["session"] = sid
                rewritten, _added = rewrite_response(message)
                send_client(rewritten)
                play_ok = message.startswith(b"RTSP/1.0 200") and (
                    b"RTP-Info:" in message or b"\r\nRange:" in message
                )
                if state["hold_rtp"] and play_ok:
                    state["hold_rtp"] = False
                    held = state["held"]
                    state["held"] = []
                    for held_item in held:
                        channel, payload = held_item[1], held_item[2]
                        send_client(b"$" + bytes((channel,)) + len(payload).to_bytes(2, "big") + payload)
        except (ConnectionError, OSError):
            pass
        finally:
            try:
                client.shutdown(socket.SHUT_RDWR)
            except OSError:
                pass

    threading.Thread(target=camera_loop, daemon=True).start()
    client_loop()
    try:
        client.close()
    except OSError:
        pass
    try:
        upstream.close()
    except OSError:
        pass


def main():
    server = socket.socket()
    server.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    server.bind(LISTEN)
    server.listen(2)
    print("xiaofang talk proxy on %s:%s" % LISTEN, flush=True)
    while True:
        client, addr = server.accept()
        print("client", addr, flush=True)
        threading.Thread(target=serve, args=(client,), daemon=True).start()


if __name__ == "__main__":
    main()
```

## Paso 6: apuntar go2rtc al proxy sin reescribir la URL en cada arranque

El servicio s6 de go2rtc borra `/dev/shm/go2rtc.yaml`, lo regenera desde tu config y luego ejecuta `/config/go2rtc` si esa ruta es ejecutable. Un wrapper en Python ahí puede arrancar el proxy, reescribir la URL generada y sustituirse por el binario real de go2rtc.

Tu `config.yaml` conserva la URL directa del paso 2. El wrapper cambia esa cadena por `rtsp://127.0.0.1:8556/unicast#tcp` en el archivo generado. Borra `/config/go2rtc` y reinicia el servicio para volver al stream directo. El talk se va con él. Si el proxy muere y go2rtc sigue vivo, la imagen de esa cámara se queda negra hasta que el servicio vuelva a lanzar el wrapper.

Guárdalo como `/config/go2rtc` (modo 755, shebang en LF). El mismo `CAMERA_IP` tiene que coincidir con la URL del `config.yaml`.

```python
#!/usr/bin/env python3
"""Start the Xiaofang talk proxy, point go2rtc at it, then run real go2rtc.

Frigate 0.18 removes exec: sources unless arbitrary exec is enabled. Leave
that switch off. The proxy adds the sendonly audio track the live view needs
for the microphone button.

Install this file as /config/go2rtc inside the Frigate container and chmod 755.
The s6 run script uses it instead of /usr/local/go2rtc/bin/go2rtc when it is
executable. CAMERA_IP must match the URL in config.yaml.
"""
import os
import socket
import subprocess
import sys
import time

CAMERA_IP = "192.168.1.50"
REAL = "/usr/local/go2rtc/bin/go2rtc"
CFG = "/dev/shm/go2rtc.yaml"
PROXY = "/config/xiaofang_talk_proxy.py"
DIRECT = "rtsp://%s/unicast#tcp" % CAMERA_IP
VIA_PROXY = "rtsp://127.0.0.1:8556/unicast#tcp"


def proxy_up():
    try:
        sock = socket.create_connection(("127.0.0.1", 8556), timeout=0.4)
    except OSError:
        return False
    sock.close()
    return True


def start_proxy():
    if proxy_up():
        print("[xiaofang-talk] proxy already up", flush=True)
        return True
    log = open("/tmp/xiaofang-talk.log", "ab", buffering=0)
    subprocess.Popen(
        ["python3", PROXY],
        stdout=log,
        stderr=log,
        start_new_session=True,
    )
    for _ in range(30):
        if proxy_up():
            print("[xiaofang-talk] proxy started", flush=True)
            return True
        time.sleep(0.1)
    print("[xiaofang-talk] proxy failed, keeping direct RTSP", flush=True)
    return False


def patch(use_proxy):
    if not os.path.isfile(CFG):
        print("[xiaofang-talk] no go2rtc yaml", flush=True)
        return
    text = open(CFG, encoding="utf-8").read()
    if use_proxy and DIRECT in text:
        text = text.replace(DIRECT, VIA_PROXY)
        open(CFG, "w", encoding="utf-8").write(text)
        print("[xiaofang-talk] stream pointed at proxy", flush=True)
        return
    if use_proxy and VIA_PROXY in text:
        print("[xiaofang-talk] stream already uses proxy", flush=True)
        return
    print("[xiaofang-talk] direct stream left unchanged", flush=True)


patch(start_proxy())
os.execv(REAL, [REAL, *sys.argv[1:]])
```

Reinicia solo go2rtc. `s6-svc` no está en el `PATH` de esta imagen. El reinicio corta todas las vistas en vivo unos segundos.

```sh
docker exec frigate /command/s6-svc -r /run/s6-rc/servicedirs/go2rtc
```

En un Compose de stock el contenedor suele llamarse `frigate`. Usa el nombre que tengas. El log tiene que incluir:

```text
[WARN] Using go2rtc binary from '/config/go2rtc'
[xiaofang-talk] proxy started
[xiaofang-talk] stream pointed at proxy
```

## Paso 7: comprobarlo sin dejar el altavoz pillado

DESCRIBE del proxy desde dentro del contenedor:

```sh
docker exec frigate python3 -c "import socket; s=socket.create_connection(('127.0.0.1',8556),timeout=8); s.sendall(b'DESCRIBE rtsp://127.0.0.1:8556/unicast RTSP/1.0\r\nCSeq: 1\r\nAccept: application/sdp\r\n\r\n'); print(s.recv(8000).decode(errors='replace'))"
```

Tiene que salir un solo `Content-Length`, `Content-Base` en `rtsp://127.0.0.1:8556/unicast/`, H.264 en `track1`, PCMA en `track2` y `a=sendonly` con `a=control:track3`.

Después el producer:

```sh
docker exec frigate python3 -c "import json,urllib.request; d=json.load(urllib.request.urlopen('http://127.0.0.1:1984/api/streams', timeout=8)); print(d['xiaofang']['producers'])"
```

Un producer tiene que listar `video, recvonly, H264`, `audio, recvonly, PCMA/8000` y `audio, sendonly, PCMA/8000`.

Recarga la UI de Frigate por HTTPS, abre la vista en vivo por WebRTC y usa el icono del micrófono. Dale un segundo al altavoz. Es flojo.

Una prueba con archivo sí hace ruido. Sáltatela si no quieres oír el altavoz. Genera un tono PCM corto y mándalo con ffmpeg a 32 kHz, o publica un archivo PCMA en la API de go2rtc como fuente temporal. Un `src=` vacío en esa API puede quitar fuentes. Para el ffmpeg que esté escribiendo al puerto 11032 cuando ya lo hayas oído, y deja el proceso del proxy en marcha.

## Qué quedó verificado

En la cámara con la que se montó esto:

- Bajada oficial de 3.2.2_112 a 3.0.3.56, luego fang-hacks 0.2.0, con las apps de nube paradas.
- `ffprobe` obtuvo un frame real de 1920x1080 más pcm_alaw. La detección de Frigate iba a 4 fps.
- Un archivo de 2 segundos en `snx_audio_playback` devolvió `PLAY_RC:0` con el RTSP `-a` todavía en marcha.
- El DESCRIBE del proxy llevaba un solo largo y `track3` sendonly. SETUP y PLAY devolvieron 200, y el RTP iba detrás de la respuesta de PLAY.
- go2rtc anunciaba `audio, sendonly, PCMA/8000`.
- Un tono de prueba PCMA salió por el altavoz. Se cortó a propósito.
- A la mañana siguiente la imagen seguía sobre 4 fps, la pista sendonly seguía anunciada y nadie escribía en el puerto 11032.

Sigue abierto: el script de arranque tras un reinicio de la cámara, y que una persona confirme el micrófono del navegador en la vista en vivo. La prueba del tono no es esa confirmación.

## Lista de comprobación

1. La cámara es una iSC5 Sonix y el firmware es 3.0.3.56, no una 3.2.x.
2. `http://IP_CAMARA/cgi-bin/status` dice que el script de fang-hacks está instalado.
3. `ffprobe rtsp://IP_CAMARA/unicast` muestra H.264 y pcm_alaw. El comando del servidor sigue llevando `-a`.
4. `snx_audio_playback` pesa 30617 bytes y el puerto 11032 escucha en la cámara.
5. `/config/go2rtc` es el wrapper, ejecutable, con shebang en LF.
6. El DESCRIBE a `127.0.0.1:8556` incluye `a=sendonly` en `track3`.
7. Las medias del producer de go2rtc incluyen `audio, sendonly, PCMA/8000`.
8. La UI va por HTTPS y la vista en vivo es WebRTC.
9. El puerto 11032 no está reenviado fuera de la LAN.
