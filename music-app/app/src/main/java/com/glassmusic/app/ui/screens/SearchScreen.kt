package com.glassmusic.app.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.glassmusic.app.data.MockData
import com.glassmusic.app.ui.PlayerState
import com.glassmusic.app.ui.components.SectionTitle
import com.glassmusic.app.ui.components.TrackRow

@Composable
fun SearchScreen(player: PlayerState, bottomPadding: Dp) {
    var query by rememberSaveable { mutableStateOf("") }
    var genre by rememberSaveable { mutableStateOf<String?>(null) }

    val results = MockData.tracks.filter { t ->
        (genre == null || t.genre == genre) &&
            (query.isBlank() ||
                t.title.contains(query, ignoreCase = true) ||
                t.artist.contains(query, ignoreCase = true))
    }

    LazyColumn(contentPadding = PaddingValues(top = 16.dp, bottom = bottomPadding)) {
        item {
            OutlinedTextField(
                value = query,
                onValueChange = { query = it },
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp),
                placeholder = { Text("Треки, исполнители, плейлисты") },
                leadingIcon = { Icon(Icons.Rounded.Search, null) },
                singleLine = true,
                shape = RoundedCornerShape(20.dp),
            )
        }
        item { SectionTitle("Жанры") }
        item {
            LazyRow(
                contentPadding = PaddingValues(horizontal = 16.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                items(MockData.genres) { g ->
                    FilterChip(
                        selected = genre == g,
                        onClick = { genre = if (genre == g) null else g },
                        label = { Text(g) },
                    )
                }
            }
        }
        item { SectionTitle("Треки") }
        if (results.isEmpty()) {
            item {
                Text("Ничего не найдено", modifier = Modifier.padding(horizontal = 20.dp))
            }
        }
        items(results) { t ->
            TrackRow(
                track = t,
                liked = t.id in player.liked,
                onClick = { player.play(t) },
                onLike = { player.toggleLike(t) },
            )
        }
    }
}
