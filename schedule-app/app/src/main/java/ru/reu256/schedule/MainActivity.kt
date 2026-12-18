package ru.reu256.schedule

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import ru.reu256.schedule.data.Prefs
import ru.reu256.schedule.ui.AppRoot
import ru.reu256.schedule.ui.ReyTheme

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        val prefs = Prefs(applicationContext)
        setContent {
            ReyTheme(mode = prefs.themeMode) {
                AppRoot(prefs)
            }
        }
    }
}
