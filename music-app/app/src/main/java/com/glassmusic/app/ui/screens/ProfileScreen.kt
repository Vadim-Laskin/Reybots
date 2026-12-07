package com.glassmusic.app.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Edit
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Slider
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.glassmusic.app.data.Prefs
import com.glassmusic.app.ui.components.GlassCard
import com.glassmusic.app.ui.components.SectionTitle
import com.glassmusic.app.ui.theme.ThemeMode

@Composable
fun ProfileScreen(prefs: Prefs, bottomPadding: Dp) {
    var editing by remember { mutableStateOf(false) }
    var cacheCleared by remember { mutableStateOf(false) }

    Column(
        Modifier
            .verticalScroll(rememberScrollState())
            .padding(top = 16.dp, bottom = bottomPadding),
    ) {
        // Шапка профиля
        GlassCard(Modifier.padding(horizontal = 16.dp)) {
            Row(
                Modifier
                    .fillMaxWidth()
                    .padding(16.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(16.dp),
            ) {
                Box(
                    Modifier
                        .size(64.dp)
                        .clip(CircleShape)
                        .background(
                            Brush.linearGradient(
                                listOf(MaterialTheme.colorScheme.primary, MaterialTheme.colorScheme.secondary),
                            ),
                        ),
                    contentAlignment = Alignment.Center,
                ) {
                    Text(
                        prefs.name.take(1).uppercase(),
                        style = MaterialTheme.typography.headlineSmall,
                        fontWeight = FontWeight.Bold,
                        color = Color.White,
                    )
                }
                Column(Modifier.weight(1f)) {
                    Text(prefs.name, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.SemiBold)
                    if (prefs.about.isNotBlank()) {
                        Text(
                            prefs.about,
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.7f),
                        )
                    }
                }
                IconButton(onClick = { editing = true }) {
                    Icon(Icons.Rounded.Edit, contentDescription = "Редактировать профиль")
                }
            }
        }

        SectionTitle("Оформление")
        GlassCard(Modifier.padding(horizontal = 16.dp)) {
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("Тема", fontWeight = FontWeight.SemiBold)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    ThemeMode.entries.forEach { m ->
                        FilterChip(
                            selected = prefs.themeMode == m,
                            onClick = { prefs.updateTheme(m) },
                            label = { Text(m.title) },
                        )
                    }
                }
                Text("Сила размытия стекла: ${prefs.blur.toInt()}", fontWeight = FontWeight.SemiBold)
                Slider(
                    value = prefs.blur,
                    onValueChange = { prefs.updateBlur(it) },
                    valueRange = 4f..48f,
                )
            }
        }

        SectionTitle("Звук")
        GlassCard(Modifier.padding(horizontal = 16.dp)) {
            Row(
                Modifier
                    .fillMaxWidth()
                    .padding(16.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column(Modifier.weight(1f)) {
                    Text("Высокое качество", fontWeight = FontWeight.SemiBold)
                    Text(
                        "Больше трафика",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.65f),
                    )
                }
                Switch(checked = prefs.highQuality, onCheckedChange = { prefs.updateQuality(it) })
            }
        }

        SectionTitle("Аккаунт")
        GlassCard(Modifier.padding(horizontal = 16.dp)) {
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text("Вход через код из Telegram-бота", fontWeight = FontWeight.SemiBold)
                Text(
                    "Скоро: в боте нажми «Музыка», получи код и введи его здесь.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.65f),
                )
                TextButton(onClick = { cacheCleared = true }) {
                    Text(if (cacheCleared) "Кэш очищен" else "Очистить кэш")
                }
                TextButton(onClick = { /* выход появится вместе с авторизацией */ }) {
                    Text("Выйти", color = Color(0xFFFF5C8A))
                }
            }
        }
    }

    if (editing) {
        var name by remember { mutableStateOf(prefs.name) }
        var about by remember { mutableStateOf(prefs.about) }
        AlertDialog(
            onDismissRequest = { editing = false },
            title = { Text("Профиль") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(
                        value = name,
                        onValueChange = { name = it },
                        singleLine = true,
                        label = { Text("Имя") },
                    )
                    OutlinedTextField(
                        value = about,
                        onValueChange = { about = it },
                        label = { Text("О себе") },
                    )
                }
            },
            confirmButton = {
                TextButton(onClick = {
                    prefs.updateProfile(name.trim(), about.trim())
                    editing = false
                }) { Text("Сохранить") }
            },
            dismissButton = { TextButton(onClick = { editing = false }) { Text("Отмена") } },
        )
    }
}
