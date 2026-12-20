package com.example.patriot

import android.Manifest
import android.annotation.SuppressLint
import android.content.pm.PackageManager
import android.graphics.Color
import android.os.Build
import android.os.Bundle
import android.view.ViewGroup
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AppCompatActivity
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import java.io.File
import org.json.JSONObject

class MainActivity : AppCompatActivity() {

    private lateinit var webView: WebView
    private var wifiServer: LocalWifiServer? = null
    private var btBridge: BluetoothBridge? = null

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        WindowCompat.setDecorFitsSystemWindows(window, false)
        hideSystemUi()

        wifiServer = LocalWifiServer(
            assets = assets,
            onClientConnected = { cid -> emitToJs("wifi_connected", cid, "") },
            onClientDisconnected = { cid -> emitToJs("wifi_disconnected", cid, "") },
            onClientMessage = { cid, msg -> emitToJs("wifi_msg", cid, msg) }
        )

        btBridge = BluetoothBridge(
            context = this,
            onStatus = { status, info -> emitToJs("bt_status", status, info) },
            onMessage = { pid, msg -> emitToJs("bt_msg", pid, msg) }
        )

        webView = WebView(this).apply {
            layoutParams = ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
            setBackgroundColor(Color.parseColor("#161922"))
            isVerticalScrollBarEnabled = false
            isHorizontalScrollBarEnabled = false
            overScrollMode = WebView.OVER_SCROLL_NEVER

            settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                allowFileAccess = true
                @Suppress("DEPRECATION")
                allowFileAccessFromFileURLs = true
                mediaPlaybackRequiresUserGesture = false
                useWideViewPort = true
                loadWithOverviewMode = true
                cacheMode = WebSettings.LOAD_NO_CACHE
            }

            addJavascriptInterface(AndroidNetJsBridge(), "AndroidNet")
            webViewClient = object : WebViewClient() {
                override fun onRenderProcessGone(
                    view: WebView?,
                    detail: android.webkit.RenderProcessGoneDetail?
                ): Boolean {
                    // Если GPU/рендер-процесс WebView упал — перезагружаем сцену вместо чёрного экрана!
                    runOnUiThread {
                        if (::webView.isInitialized) {
                            webView.loadUrl("file:///android_asset/index.html")
                        }
                    }
                    return true
                }
            }
            webChromeClient = object : WebChromeClient() {
                override fun onConsoleMessage(cm: android.webkit.ConsoleMessage): Boolean {
                    android.util.Log.d(
                        "PatriotWebView",
                        "${cm.messageLevel()}: ${cm.message()} (${cm.sourceId()}:${cm.lineNumber()})"
                    )
                    return super.onConsoleMessage(cm)
                }
            }
        }

        setContentView(webView)

        if (savedInstanceState == null) {
            webView.loadUrl("file:///android_asset/index.html")
        }

        // Системная кнопка/жест «Назад»: закрывает открытые окна/меню, в игре открывает паузу-меню
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (!::webView.isInitialized) {
                    finish()
                    return
                }
                webView.evaluateJavascript(
                    "(function(){ return (window.CinemaSim && window.CinemaSim.UI && window.CinemaSim.UI.handleHardwareBack) ? window.CinemaSim.UI.handleHardwareBack() : 'EXIT_ALLOWED'; })()"
                ) { raw ->
                    val res = raw?.trim()?.trim('"') ?: ""
                    if (res == "EXIT_ALLOWED") {
                        finish()
                    }
                }
            }
        })
    }

    private fun emitToJs(type: String, peerId: String, payload: String) {
        val obj = JSONObject()
        obj.put("type", type)
        obj.put("peerId", peerId)
        obj.put("payload", payload)
        val escaped = JSONObject.quote(obj.toString())
        runOnUiThread {
            if (::webView.isInitialized) {
                webView.evaluateJavascript(
                    "window.CinemaSim && window.CinemaSim.Net && window.CinemaSim.Net._onNativeEvent($escaped);",
                    null
                )
            }
        }
    }

    private fun requestBtPermissionsIfNeeded() {
        val perms = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            arrayOf(
                Manifest.permission.BLUETOOTH_CONNECT,
                Manifest.permission.BLUETOOTH_SCAN,
                Manifest.permission.BLUETOOTH_ADVERTISE
            )
        } else {
            arrayOf(Manifest.permission.ACCESS_FINE_LOCATION)
        }
        val missing = perms.filter {
            ContextCompat.checkSelfPermission(this, it) != PackageManager.PERMISSION_GRANTED
        }
        if (missing.isNotEmpty()) {
            ActivityCompat.requestPermissions(this, missing.toTypedArray(), 101)
        }
    }

    inner class AndroidNetJsBridge {
        @JavascriptInterface
        fun isAndroid(): Boolean = true

        @JavascriptInterface
        fun getLocalIp(): String = LocalWifiServer.getLocalIpAddress()

        @JavascriptInterface
        fun startWifiHost(): String {
            return wifiServer?.start(8088, 8089) ?: "127.0.0.1"
        }

        @JavascriptInterface
        fun stopWifiHost() {
            wifiServer?.stop()
        }

        @JavascriptInterface
        fun wifiBroadcast(json: String) {
            wifiServer?.broadcast(json)
        }

        @JavascriptInterface
        fun requestBtPermissions() {
            runOnUiThread { requestBtPermissionsIfNeeded() }
        }

        @JavascriptInterface
        fun getBtPairedDevices(): String {
            return btBridge?.getPairedDevicesJson() ?: "[]"
        }

        @JavascriptInterface
        fun startBtHost(): Boolean {
            runOnUiThread { requestBtPermissionsIfNeeded() }
            return btBridge?.startHost() ?: false
        }

        @JavascriptInterface
        fun connectBt(address: String): Boolean {
            runOnUiThread { requestBtPermissionsIfNeeded() }
            return btBridge?.connectTo(address) ?: false
        }

        @JavascriptInterface
        fun btSend(json: String) {
            btBridge?.send(json)
        }

        @JavascriptInterface
        fun stopBt() {
            btBridge?.stop()
        }

        // Нативное дублирование слотов сохранений в filesDir/saves/ (не стирается при очистке кэша WebView и работает с Android Auto Backup)
        private fun safeSlotFile(slotId: String): File {
            val clean = slotId.replace(Regex("[^a-zA-Z0-9_-]"), "_")
            val dir = File(filesDir, "saves")
            if (!dir.exists()) dir.mkdirs()
            return File(dir, "$clean.json")
        }

        @JavascriptInterface
        fun saveSlotFile(slotId: String, json: String): Boolean {
            return try {
                safeSlotFile(slotId).writeText(json, Charsets.UTF_8)
                true
            } catch (_: Exception) {
                false
            }
        }

        @JavascriptInterface
        fun loadSlotFile(slotId: String): String {
            return try {
                val f = safeSlotFile(slotId)
                if (f.exists()) f.readText(Charsets.UTF_8) else ""
            } catch (_: Exception) {
                ""
            }
        }

        @JavascriptInterface
        fun deleteSlotFile(slotId: String): Boolean {
            return try {
                val f = safeSlotFile(slotId)
                if (f.exists()) f.delete() else true
            } catch (_: Exception) {
                false
            }
        }
    }

    override fun onPause() {
        if (::webView.isInitialized) {
            webView.evaluateJavascript(
                "window.CinemaSim && window.CinemaSim.State && window.CinemaSim.State.data && window.CinemaSim.State.save();",
                null
            )
            webView.onPause()
        }
        super.onPause()
    }

    override fun onResume() {
        super.onResume()
        if (::webView.isInitialized) {
            webView.onResume()
        }
        hideSystemUi()
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) hideSystemUi()
    }

    override fun onDestroy() {
        wifiServer?.stop()
        btBridge?.stop()
        webView.destroy()
        super.onDestroy()
    }

    private fun hideSystemUi() {
        val controller = WindowCompat.getInsetsController(window, window.decorView)
        controller.systemBarsBehavior =
            WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        controller.hide(WindowInsetsCompat.Type.systemBars())
    }
}
