package com.example.patriot

import android.annotation.SuppressLint
import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothManager
import android.bluetooth.BluetoothServerSocket
import android.bluetooth.BluetoothSocket
import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.io.OutputStream
import java.util.UUID
import java.util.concurrent.CopyOnWriteArrayList
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Нативный Android Bluetooth RFCOMM мост для кооперативной игры Android ↔ Android без Wi-Fi и интернета.
 */
class BluetoothBridge(
    private val context: Context,
    private val onStatus: (String, String) -> Unit,
    private val onMessage: (String, String) -> Unit
) {
    private val serviceUuid: UUID = UUID.fromString("8c2f4b10-5a7e-4b9c-9d11-2a3b4c5d6e7f")
    private val running = AtomicBoolean(false)
    private var serverSocket: BluetoothServerSocket? = null
    private val peers = CopyOnWriteArrayList<BtPeer>()
    private var peerCounter = 0

    data class BtPeer(val id: String, val socket: BluetoothSocket, val out: OutputStream)

    private fun getAdapter(): BluetoothAdapter? {
        val mgr = context.getSystemService(Context.BLUETOOTH_SERVICE) as? BluetoothManager
        return mgr?.adapter
    }

    @SuppressLint("MissingPermission")
    fun getPairedDevicesJson(): String {
        val arr = JSONArray()
        try {
            val adapter = getAdapter() ?: return "[]"
            if (!adapter.isEnabled) return "[]"
            adapter.bondedDevices?.forEach { dev ->
                val obj = JSONObject()
                obj.put("name", dev.name ?: "Android")
                obj.put("address", dev.address)
                arr.put(obj)
            }
        } catch (_: SecurityException) {
            return "[]"
        } catch (_: Exception) {
            return "[]"
        }
        return arr.toString()
    }

    @SuppressLint("MissingPermission")
    fun startHost(): Boolean {
        stop()
        val adapter = getAdapter()
        if (adapter == null || !adapter.isEnabled) {
            onStatus("error", "Включите Bluetooth на телефоне!")
            return false
        }
        running.set(true)
        Thread {
            try {
                serverSocket = adapter.listenUsingRfcommWithServiceRecord("PATRIOT_RENTAL_COOP", serviceUuid)
                onStatus("host_ready", "Bluetooth Хост активен! Ожидание подключений...")
                while (running.get()) {
                    val sock = serverSocket?.accept() ?: break
                    val pid = "bt_${++peerCounter}"
                    val peer = BtPeer(pid, sock, sock.outputStream)
                    peers.add(peer)
                    onStatus("peer_connected", pid)
                    Thread { readLoop(peer) }.start()
                }
            } catch (e: SecurityException) {
                onStatus("error", "Нет разрешения Bluetooth!")
            } catch (e: Exception) {
                if (running.get()) onStatus("error", "Bluetooth: ${e.message}")
            }
        }.start()
        return true
    }

    @SuppressLint("MissingPermission")
    fun connectTo(address: String): Boolean {
        stop()
        val adapter = getAdapter()
        if (adapter == null || !adapter.isEnabled) {
            onStatus("error", "Включите Bluetooth на телефоне!")
            return false
        }
        running.set(true)
        Thread {
            try {
                val device = adapter.getRemoteDevice(address)
                val sock = device.createRfcommSocketToServiceRecord(serviceUuid)
                try { adapter.cancelDiscovery() } catch (_: Exception) {}
                sock.connect()
                val peer = BtPeer("bt_host", sock, sock.outputStream)
                peers.add(peer)
                onStatus("client_connected", device.name ?: address)
                readLoop(peer)
            } catch (e: SecurityException) {
                onStatus("error", "Нет разрешения Bluetooth!")
            } catch (e: Exception) {
                onStatus("error", "Не удалось подключиться по BT: ${e.message}")
            }
        }.start()
        return true
    }

    private fun readLoop(peer: BtPeer) {
        try {
            val reader = BufferedReader(InputStreamReader(peer.socket.inputStream, Charsets.UTF_8))
            while (running.get() && peer.socket.isConnected) {
                val line = reader.readLine() ?: break
                if (line.isNotEmpty()) onMessage(peer.id, line)
            }
        } catch (_: Exception) {
        } finally {
            peers.remove(peer)
            try { peer.socket.close() } catch (_: Exception) {}
            onStatus("peer_disconnected", peer.id)
        }
    }

    fun send(text: String) {
        val bytes = (text.replace("\n", " ") + "\n").toByteArray(Charsets.UTF_8)
        peers.forEach { p ->
            try {
                synchronized(p.out) {
                    p.out.write(bytes)
                    p.out.flush()
                }
            } catch (_: Exception) {
                peers.remove(p)
            }
        }
    }

    fun stop() {
        running.set(false)
        try { serverSocket?.close() } catch (_: Exception) {}
        serverSocket = null
        peers.forEach {
            try { it.socket.close() } catch (_: Exception) {}
        }
        peers.clear()
    }
}
