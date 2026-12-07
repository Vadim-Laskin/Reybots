package com.glassmusic.app

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import com.glassmusic.app.data.Prefs
import com.glassmusic.app.ui.AppRoot
import com.glassmusic.app.ui.theme.GlassMusicTheme

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        val prefs = Prefs(applicationContext)
        setContent {
            GlassMusicTheme(mode = prefs.themeMode) {
                AppRoot(prefs)
            }
        }
    }
}
