package com.glassmusic.app.ui.screens

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.glassmusic.app.data.MockData
import com.glassmusic.app.ui.PlayerState
import com.glassmusic.app.ui.components.Cover
import com.glassmusic.app.ui.components.GlassCard
import com.glassmusic.app.ui.components.SectionTitle
import com.glassmusic.app.ui.components.TrackRow

@Composable
fun HomeScreen(player: PlayerState, bottomPadding: androidx.compose.ui.unit.Dp, userName: String) {
    val recommended = androidx.compose.runtime.remember { MockData.tracks.shuffled() }
    LazyColumn(contentPadding = PaddingValues(top = 16.dp, bottom = bottomPadding)) {
        item {
            Text(
                "Привет, $userName",
                modifier = Modifier.padding(horizontal = 20.dp),
                style = MaterialTheme.typography.headlineMedium,
                fontWeight = FontWeight.Bold,
            )
        }
        item { SectionTitle("Рекомендации для тебя") }
        item {
            // Пока случайный порядок. Позже сюда придут рекомендации с сервера.
            LazyRow(
                contentPadding = PaddingValues(horizontal = 16.dp),
                horizontalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                items(recommended) { t ->
                    GlassCard(Modifier.width(150.dp)) {
                        Column(
                            Modifier
                                .clickable { player.play(t) }
                                .padding(10.dp),
                        ) {
                            Cover(t.color, 130.dp)
                            Text(
                                t.title,
                                modifier = Modifier.padding(top = 8.dp),
                                fontWeight = FontWeight.SemiBold,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                            Text(
                                t.artist,
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.65f),
                                maxLines = 1,
                            )
                        }
                    }
                }
            }
        }
        item { SectionTitle("Популярное") }
        items(MockData.tracks) { t ->
            TrackRow(
                track = t,
                liked = t.id in player.liked,
                onClick = { player.play(t) },
                onLike = { player.toggleLike(t) },
            )
        }
    }
}
