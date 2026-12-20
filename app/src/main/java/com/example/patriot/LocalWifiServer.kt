package com.example.patriot

import android.content.res.AssetManager
import android.util.Base64
import java.io.BufferedInputStream
import java.io.BufferedReader
import java.io.ByteArrayOutputStream
import java.io.InputStream
import java.io.InputStreamReader
import java.io.OutputStream
import java.net.Inet4Address
import java.net.NetworkInterface
import java.net.ServerSocket
import java.net.Socket
import java.security.MessageDigest
import java.util.concurrent.CopyOnWriteArrayList
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Самодостаточный локальный Wi-Fi сервер без сторонних зависимостей:
 * - Порт 8088: HTTP-раздача самой игры из assets/ (подключаются даже браузеры iPhone/ПК!)
 * - Порт 8089: Чистый RFC 6455 WebSocket-сервер для кооперативной синхронизации.
 */
class LocalWifiServer(
    private val assets: AssetManager,
    private val onClientConnected: (String) -> Unit,
    private val onClientDisconnected: (String) -> Unit,
    private val onClientMessage: (String, String) -> Unit
) {
    private val running = AtomicBoolean(false)
    private var httpServer: ServerSocket? = null
    private var wsServer: ServerSocket? = null
    private val clients = CopyOnWriteArrayList<WsClient>()
    private var clientCounter = 0

    data class WsClient(
        val id: String,
        val socket: Socket,
        val out: OutputStream
    )

    fun start(httpPort: Int = 8088, wsPort: Int = 8089): String {
        if (running.get()) return getLocalIpAddress()
        running.set(true)

        Thread {
            try {
                httpServer = ServerSocket(httpPort)
                while (running.get()) {
                    val s = httpServer?.accept() ?: break
                    Thread { handleHttp(s) }.start()
                }
            } catch (_: Exception) {
            }
        }.start()

        Thread {
            try {
                wsServer = ServerSocket(wsPort)
                while (running.get()) {
                    val s = wsServer?.accept() ?: break
                    Thread { handleWs(s) }.start()
                }
            } catch (_: Exception) {
            }
        }.start()

        return getLocalIpAddress()
    }

    fun stop() {
        running.set(false)
        try { httpServer?.close() } catch (_: Exception) {}
        try { wsServer?.close() } catch (_: Exception) {}
        clients.forEach {
            try { it.socket.close() } catch (_: Exception) {}
        }
        clients.clear()
    }

    fun isRunning(): Boolean = running.get()

    fun broadcast(text: String) {
        val frame = encodeWsTextFrame(text)
        clients.forEach { client ->
            try {
                synchronized(client.out) {
                    client.out.write(frame)
                    client.out.flush()
                }
            } catch (_: Exception) {
                clients.remove(client)
            }
        }
    }

    fun sendTo(clientId: String, text: String) {
        val frame = encodeWsTextFrame(text)
        clients.find { it.id == clientId }?.let { client ->
            try {
                synchronized(client.out) {
                    client.out.write(frame)
                    client.out.flush()
                }
            } catch (_: Exception) {
                clients.remove(client)
            }
        }
    }

    private fun handleHttp(socket: Socket) {
        try {
            socket.soTimeout = 4000
            val reader = BufferedReader(InputStreamReader(socket.getInputStream()))
            val reqLine = reader.readLine() ?: return
            val parts = reqLine.split(" ")
            var rawPath = if (parts.size >= 2) parts[1] else "/"
            val qIdx = rawPath.indexOf('?')
            if (qIdx != -1) rawPath = rawPath.substring(0, qIdx)
            if (rawPath == "/" || rawPath.isEmpty()) rawPath = "/index.html"
            val assetPath = rawPath.trimStart('/')
            if (assetPath.contains("..")) return

            val out = socket.getOutputStream()
            try {
                val bytes = assets.open(assetPath).use { it.readBytes() }
                val mime = when {
                    assetPath.endsWith(".html") -> "text/html; charset=utf-8"
                    assetPath.endsWith(".css") -> "text/css; charset=utf-8"
                    assetPath.endsWith(".js") -> "application/javascript; charset=utf-8"
                    assetPath.endsWith(".png") -> "image/png"
                    else -> "application/octet-stream"
                }
                val header = "HTTP/1.1 200 OK\r\n" +
                    "Content-Type: $mime\r\n" +
                    "Content-Length: ${bytes.size}\r\n" +
                    "Access-Control-Allow-Origin: *\r\n" +
                    "Connection: close\r\n\r\n"
                out.write(header.toByteArray(Charsets.UTF_8))
                out.write(bytes)
                out.flush()
            } catch (_: Exception) {
                val body = "404 Not Found"
                val header = "HTTP/1.1 404 Not Found\r\nContent-Length: ${body.length}\r\nConnection: close\r\n\r\n$body"
                out.write(header.toByteArray(Charsets.UTF_8))
                out.flush()
            }
        } catch (_: Exception) {
        } finally {
            try { socket.close() } catch (_: Exception) {}
        }
    }

    private fun handleWs(socket: Socket) {
        var client: WsClient? = null
        try {
            val input = BufferedInputStream(socket.getInputStream())
            val out = socket.getOutputStream()

            // Читаем HTTP Upgrade заголовки до \r\n\r\n
            val headerBytes = ByteArrayOutputStream()
            var prev3 = 0; var prev2 = 0; var prev1 = 0
            while (true) {
                val b = input.read()
                if (b == -1) return
                headerBytes.write(b)
                if (prev3 == '\r'.code && prev2 == '\n'.code && prev1 == '\r'.code && b == '\n'.code) break
                prev3 = prev2; prev2 = prev1; prev1 = b
                if (headerBytes.size() > 8192) return
            }

            val headersText = headerBytes.toString("UTF-8")
            var wsKey: String? = null
            headersText.split("\r\n").forEach { line ->
                if (line.lowercase().startsWith("sec-websocket-key:")) {
                    wsKey = line.substringAfter(":").trim()
                }
            }
            if (wsKey == null) return

            val acceptSrc = wsKey + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"
            val sha1 = MessageDigest.getInstance("SHA-1").digest(acceptSrc.toByteArray(Charsets.UTF_8))
            val acceptKey = Base64.encodeToString(sha1, Base64.NO_WRAP)

            val resp = "HTTP/1.1 101 Switching Protocols\r\n" +
                "Upgrade: websocket\r\n" +
                "Connection: Upgrade\r\n" +
                "Sec-WebSocket-Accept: $acceptKey\r\n\r\n"
            out.write(resp.toByteArray(Charsets.UTF_8))
            out.flush()

            val id = "wifi_${++clientCounter}"
            client = WsClient(id, socket, out)
            clients.add(client)
            onClientConnected(id)

            while (running.get() && !socket.isClosed) {
                val msg = readWsTextFrame(input) ?: break
                onClientMessage(id, msg)
            }
        } catch (_: Exception) {
        } finally {
            client?.let {
                clients.remove(it)
                onClientDisconnected(it.id)
            }
            try { socket.close() } catch (_: Exception) {}
        }
    }

    private fun readFully(input: InputStream, buf: ByteArray): Boolean {
        var offset = 0
        while (offset < buf.size) {
            val r = input.read(buf, offset, buf.size - offset)
            if (r == -1) return false
            offset += r
        }
        return true
    }

    private fun readWsTextFrame(input: InputStream): String? {
        val b0 = input.read()
        if (b0 == -1) return null
        val opcode = b0 and 0x0F
        if (opcode == 8) return null // Close frame

        val b1 = input.read()
        if (b1 == -1) return null
        val masked = (b1 and 0x80) != 0
        var payloadLen = (b1 and 0x7F).toLong()

        if (payloadLen == 126L) {
            val ext = ByteArray(2)
            if (!readFully(input, ext)) return null
            payloadLen = (((ext[0].toInt() and 0xFF) shl 8) or (ext[1].toInt() and 0xFF)).toLong()
        } else if (payloadLen == 127L) {
            val ext = ByteArray(8)
            if (!readFully(input, ext)) return null
            payloadLen = 0L
            for (i in 0 until 8) {
                payloadLen = (payloadLen shl 8) or (ext[i].toInt() and 0xFF).toLong()
            }
        }
        if (payloadLen > 1_000_000L) return null

        val maskKey = ByteArray(4)
        if (masked && !readFully(input, maskKey)) return null

        val payload = ByteArray(payloadLen.toInt())
        if (!readFully(input, payload)) return null

        if (masked) {
            for (i in payload.indices) {
                payload[i] = (payload[i].toInt() xor maskKey[i % 4].toInt()).toByte()
            }
        }
        if (opcode == 9) return "" // Ping
        return String(payload, Charsets.UTF_8)
    }

    private fun encodeWsTextFrame(text: String): ByteArray {
        val payload = text.toByteArray(Charsets.UTF_8)
        val out = ByteArrayOutputStream()
        out.write(0x81) // FIN + Text
        val len = payload.size
        when {
            len <= 125 -> out.write(len)
            len <= 65535 -> {
                out.write(126)
                out.write((len shr 8) and 0xFF)
                out.write(len and 0xFF)
            }
            else -> {
                out.write(127)
                for (i in 7 downTo 0) out.write(((len.toLong() shr (i * 8)) and 0xFF).toInt())
            }
        }
        out.write(payload)
        return out.toByteArray()
    }

    companion object {
        fun getLocalIpAddress(): String {
            try {
                val ifaces = NetworkInterface.getNetworkInterfaces()
                while (ifaces.hasMoreElements()) {
                    val iface = ifaces.nextElement()
                    if (!iface.isUp || iface.isLoopback) continue
                    val addrs = iface.inetAddresses
                    while (addrs.hasMoreElements()) {
                        val addr = addrs.nextElement()
                        if (!addr.isLoopbackAddress && addr is Inet4Address) {
                            val ip = addr.hostAddress ?: continue
                            if (ip.startsWith("192.168.") || ip.startsWith("10.") || ip.startsWith("172.")) {
                                return ip
                            }
                        }
                    }
                }
            } catch (_: Exception) {
            }
            return "127.0.0.1"
        }
    }
}
