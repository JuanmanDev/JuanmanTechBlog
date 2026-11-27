---
title: "Audio bidireccional en Frigate: que las cámaras Yi y Tuya puedan hablar"
short: "Guía paso a paso con comandos y capturas: comprobar el backchannel, configurar yi-hack y go2rtc, y resolver las trampas que dejan el altavoz mudo."
tags:
  - Frigate
  - go2rtc
  - RTSP
  - Domótica
  - Yi
  - Tuya
  - Linux
created: 2026-11-26 12:00
updated: 2026-11-26 12:00
image: ./shots/shot-01-describe-sdp.png
---

# Que la cámara hable: audio bidireccional en Frigate

Frigate puede reproducir sonido por el altavoz de una cámara. El botón de hablar de la interfaz envía el micrófono a go2rtc, y go2rtc lo manda a la cámara por RTSP. Se llama **two-way talk** o **backchannel** (canal de audio de vuelta). Solo funciona si se cumplen tres cosas:

1. La cámara ofrece un backchannel en su SDP (la descripción de la sesión).
2. El firmware de la cámara acepta audio por ese canal.
3. La configuración de go2rtc no lo desactiva.

Esta guía recorre cada punto con los comandos a ejecutar y el aspecto que debe tener la salida. Cubre cámaras Yi con el firmware **yi-hack** y cámaras Tuya expuestas mediante **tuya-rtsp-bridge**.

> **Sobre las capturas.** Las imágenes de terminal son maquetas renderizadas de la salida real de los comandos, con las direcciones del host difuminadas. Muestran la forma esperada de cada resultado, no una captura en vivo de una cámara concreta.

## Qué necesitas

- Acceso SSH a la cámara (yi-hack lo habilita) o al host del puente.
- Acceso de shell a la máquina que ejecuta Frigate (Docker).
- La IP de la cámara. Sustituye `IP_CAMARA` en cada comando.

## Paso 1: comprobar si la cámara ofrece backchannel

El backchannel es la vía de audio de vuelta, del móvil o del PC a la cámara. La cámara lo anuncia en su SDP. Pide el SDP con un `DESCRIBE` RTSP directo que incluya el encabezado `Require` del backchannel de ONVIF:

```sh
python3 -c "
import socket
s=socket.create_connection(('IP_CAMARA',554),timeout=8)
s.sendall(b'DESCRIBE rtsp://IP_CAMARA/ch0_0.h264 RTSP/1.0\r\nCSeq: 1\r\nAccept: application/sdp\r\nRequire: www.onvif.org/ver20/backchannel\r\n\r\n')
print(s.recv(4000).decode(errors='replace'))"
```

Lee el bloque `m=audio`:

* `a=sendonly` dentro de `m=audio`: la cámara ofrece backchannel. Sigue con el paso siguiente.
* Sin `sendonly` en el bloque de audio: la cámara no lo ofrece. Frigate no lo arreglará desde su configuración. Revisa primero el firmware (paso 2).

![Salida del SDP con a=sendonly dentro del bloque de audio](./shots/shot-01-describe-sdp.png)

## Paso 2: cámaras Yi con yi-hack

### 2a. Configurar las opciones necesarias

Abre la configuración en la cámara:

```sh
vi /tmp/sd/yi-hack/etc/system.conf
```

Comprueba que estas cuatro líneas están puestas:

```ini
RTSP=yes
RTSP_AUDIO=ulaw
SPEAKER_AUDIO=yes
ONVIF_AUDIO_BC=G711
```

![system.conf de yi-hack](./shots/shot-04-yihack-config.png)

Qué hace cada una:

- `RTSP=yes` arranca el servidor RTSP.
- `RTSP_AUDIO=ulaw` es el formato de audio de subida. Usa `ulaw`; `aac` rompe `rRTSPServer` en este firmware.
- `SPEAKER_AUDIO=yes` crea la FIFO que lleva tu audio hasta la cámara.
- `ONVIF_AUDIO_BC=G711` anuncia el backchannel por ONVIF.

Con esto, el script de arranque lanza `rRTSPServer` con `-b ulaw`.

### 2b. Confirmar que el binario acepta `-b`

Antes de tocar nada más, comprueba que el servidor instalado entiende el flag:

```sh
cd /tmp/sd/yi-hack/bin
./rRTSPServer -h 2>&1 | grep -- "-b"
```

Si el binario lo soporta, verás una línea como esta:

![Ayuda de rRTSPServer con -b](./shots/shot-02-yihack-binary-has-b.png)

Si aparece `unrecognized option: b`, el firmware es demasiado antiguo y los scripts de arranque (`system.sh`, `wd_rtsp.sh`) nunca pasarán el flag:

![rRTSPServer antiguo sin -b](./shots/shot-03-yihack-binary-old.png)

**Solución:** actualiza yi-hack a una versión que incluya un `rRTSPServer` más nuevo. Mientras tanto, esa cámara solo escucha.

### 2c. Revisar el proceso en ejecución

```sh
ps | grep [r]RTSPServer
```

El proceso en marcha debe incluir `-b ulaw`:

![Un rRTSPServer con -b ulaw](./shots/shot-05-yihack-ps-ok.png)

### 2d. Revisar la FIFO

La ruta del altavoz es una tubería con nombre que se crea al arrancar con `SPEAKER_AUDIO=yes`:

```sh
ls -l /tmp/audio_in_fifo
```

![FIFO presente](./shots/shot-07-yihack-fifo.png)

Si el archivo no existe, reiniciar el servicio no lo crea. Reinicia la cámara (unos 80 segundos):

```sh
reboot
```

## Paso 3: resolver las trampas en la cámara

### Trampa A: dos instancias de `rRTSPServer`

Una instancia antigua arrancada sin `-b` puede seguir corriendo junto a la nueva. La que gane el puerto 554 decide el comportamiento.

![Dos instancias de rRTSPServer en el puerto 554](./shots/shot-06-yihack-ps-two-instances.png)

Reinicia la cámara para dejar una sola instancia:

```sh
reboot
```

Después repite `ps | grep [r]RTSPServer` y confirma una única línea con `-b ulaw`.

## Paso 4: go2rtc y Frigate

En el `config.yaml` de Frigate, la URL del stream **no** debe terminar en `#backchannel=0`. Ese flag desactiva el canal de vuelta aunque la cámara lo ofrezca.

```yaml
go2rtc:
  streams:
    camara_yi_a:
      - rtsp://IP_CAMARA/ch0_0.h264#tcp
```

![Config de go2rtc sin #backchannel=0](./shots/shot-08-go2rtc-config.png)

Busca la línea con `#backchannel=0` (las configuraciones antiguas suelen tenerla) y borra esa parte:

```sh
grep -n "backchannel=0" /ruta/a/frigate/config/config.yaml
```

Si no hay salida, el flag ya no está.

Después reinicia Frigate. go2rtc negocia el SDP al conectar y no siempre vuelve a leerlo:

```sh
docker restart frigate
```

Confirma la negociación en los logs:

```sh
docker logs frigate 2>&1 | grep -i backchannel
```

Una línea con `backchannel=ok` indica que el botón de hablar puede enviar audio:

![Log de go2rtc con backchannel=ok](./shots/shot-09-frigate-logs-backchannel.png)

## Paso 5: cámaras Tuya (tuya-rtsp-bridge)

Las Tuya puenteadas así anuncian el backchannel de forma nativa. Ejecuta el paso 1 para confirmar `a=sendonly` dentro de `m=audio`. Si está, solo debes evitar `#backchannel=0` en sus URLs de go2rtc. Los pasos de yi-hack no les aplican.

## Estado actual

| Cámara | Backchannel en SDP | Qué se hizo |
|---|---|---|
| Yi A | Sí | Se quitó `#backchannel=0`; `-b ulaw` activo |
| Yi B | Sí | Se quitó `#backchannel=0`; `-b ulaw` activo |
| Yi C | **No** | `rRTSPServer` antiguo sin `-b`. Requiere actualizar yi-hack |
| Tuya A / Tuya B | Sí | Lo anuncian de forma nativa; sin `#backchannel=0` |

**Pendiente de prueba real:** hablar por el altavoz desde Frigate de extremo a extremo. Está verificada la negociación del SDP; el audio en sí no.

## Límites

- **HTTPS obligatorio.** El micrófono del navegador necesita un contexto seguro. Si Frigate se sirve por HTTP, el botón no capturará audio.
- **Un yi-hack antiguo no tiene backchannel.** Sin `-b`, hay que actualizar yi-hack o asumir que la cámara solo escucha.

## Lista de comprobación

1. `DESCRIBE` devuelve `a=sendonly` dentro de `m=audio`.
2. `system.conf` tiene las cuatro opciones de yi-hack (solo Yi).
3. `rRTSPServer -h` lista `-b` (solo Yi).
4. `ps` muestra un único `rRTSPServer -b ulaw`.
5. `/tmp/audio_in_fifo` existe.
6. La URL de go2rtc no tiene `#backchannel=0`.
7. `docker logs frigate` muestra `backchannel=ok`.
8. Frigate se sirve por HTTPS.
