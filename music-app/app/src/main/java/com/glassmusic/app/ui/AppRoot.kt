package com.glassmusic.app.ui

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Home
import androidx.compose.material.icons.rounded.Person
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.glassmusic.app.data.Prefs
import androidx.compose.material.icons.rounded.Menu
import com.glassmusic.app.ui.components.AppBackground
import com.glassmusic.app.ui.components.AppIcons
import com.glassmusic.app.ui.components.Cover
import com.glassmusic.app.ui.components.glassPanel
import com.glassmusic.app.ui.screens.HomeScreen
import com.glassmusic.app.ui.screens.LibraryScreen
import com.glassmusic.app.ui.screens.ProfileScreen
import com.glassmusic.app.ui.screens.SearchScreen
import dev.chrisbanes.haze.HazeState
import dev.chrisbanes.haze.hazeSource

private enum class Tab(val title: String, val icon: ImageVector) {
    HOME("Главная", Icons.Rounded.Home),
    SEARCH("Поиск", Icons.Rounded.Search),
    LIBRARY("Моя музыка", Icons.Rounded.Menu),
    PROFILE("Профиль", Icons.Rounded.Person),
}

@Composable
fun AppRoot(prefs: Prefs) {
    var tab by rememberSaveable { mutableStateOf(Tab.HOME) }
    val player = remember { PlayerState() }
    val hazeState = remember { HazeState() }
    val blur = prefs.blur.dp

    // Высота нижней зоны (меню + мини-плеер), чтобы список не прятался под стеклом
    val bottomPadding = if (player.current != null) 190.dp else 120.dp

    AppBackground {
        // Содержимое экранов — это то, что размывается под стеклянными панелями
        Box(
            Modifier
                .fillMaxSize()
                .hazeSource(state = hazeState)
                .windowInsetsPadding(WindowInsets.statusBars),
        ) {
            when (tab) {
                Tab.HOME -> HomeScreen(player, bottomPadding, prefs.name)
                Tab.SEARCH -> SearchScreen(player, bottomPadding)
                Tab.LIBRARY -> LibraryScreen(player, bottomPadding)
                Tab.PROFILE -> ProfileScreen(prefs, bottomPadding)
            }
        }

        Column(
            Modifier
                .align(Alignment.BottomCenter)
                .fillMaxWidth()
                .windowInsetsPadding(WindowInsets.navigationBars)
                .padding(horizontal = 12.dp, vertical = 8.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            player.current?.let { track ->
                Row(
                    Modifier
                        .fillMaxWidth()
                        .glassPanel(hazeState, blur, RoundedCornerShape(22.dp))
                        .clickable { /* полный экран плеера — следующий шаг */ }
                        .padding(10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    Cover(track.color, 44.dp)
                    Column(Modifier.weight(1f)) {
                        Text(track.title, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        Text(
                            track.artist,
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.65f),
                            maxLines = 1,
                        )
                    }
                    IconButton(onClick = { player.toggle() }) {
                        Icon(
                            if (player.isPlaying) AppIcons.Pause else Icons.Rounded.PlayArrow,
                            contentDescription = if (player.isPlaying) "Пауза" else "Играть",
                        )
                    }
                    IconButton(onClick = { player.next() }) {
                        Icon(AppIcons.SkipNext, contentDescription = "Следующий")
                    }
                }
            }

            NavigationBar(
                modifier = Modifier.glassPanel(hazeState, blur, RoundedCornerShape(28.dp)),
                containerColor = Color.Transparent,
                windowInsets = WindowInsets(0, 0, 0, 0),
            ) {
                Tab.entries.forEach { t ->
                    NavigationBarItem(
                        selected = tab == t,
                        onClick = { tab = t },
                        icon = { Icon(t.icon, contentDescription = t.title) },
                        label = { Text(t.title, maxLines = 1) },
                        colors = NavigationBarItemDefaults.colors(
                            indicatorColor = MaterialTheme.colorScheme.primary.copy(alpha = 0.25f),
                        ),
                    )
                }
            }
        }
    }
}
