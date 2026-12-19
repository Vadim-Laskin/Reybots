package ru.reu256.schedule.ui

import androidx.compose.animation.animateColorAsState
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/** Стеклянная «жидкая» подложка: полупрозрачная заливка, блик сверху и светящаяся рамка. */
fun Modifier.glass(shape: RoundedCornerShape, tint: Color, dark: Boolean): Modifier {
    val edgeHi = Color.White.copy(alpha = if (dark) .38f else .85f)
    val edgeLo = Color.White.copy(alpha = if (dark) .06f else .25f)
    return this
        .shadow(18.dp, shape, ambientColor = Color.Black.copy(alpha = .25f), spotColor = Color.Black.copy(alpha = .35f))
        .clip(shape)
        .background(
            Brush.verticalGradient(
                listOf(tint.copy(alpha = .78f), tint.copy(alpha = .62f)),
            ),
        )
        .background(
            Brush.linearGradient(
                listOf(Color.White.copy(alpha = if (dark) .14f else .40f), Color.Transparent, Color.White.copy(alpha = if (dark) .05f else .15f)),
            ),
        )
        .border(BorderStroke(1.dp, Brush.linearGradient(listOf(edgeHi, edgeLo, edgeHi))), shape)
}

class GlassTab(val icon: ImageVector, val label: String)

/** Плавающая навигация в стиле «жидкого стекла». */
@Composable
fun GlassNavBar(tabs: List<GlassTab>, selected: Int, onSelect: (Int) -> Unit, modifier: Modifier = Modifier) {
    val pal = LocalPalette.current
    val dark = pal.bg.red + pal.bg.green + pal.bg.blue < 1.5f
    Box(modifier.navigationBarsPadding().padding(horizontal = 40.dp, vertical = 12.dp)) {
        Row(
            Modifier.glass(RoundedCornerShape(32.dp), pal.card, dark).padding(6.dp),
            horizontalArrangement = Arrangement.spacedBy(4.dp),
        ) {
            tabs.forEachIndexed { i, t ->
                val on = i == selected
                val bg by animateColorAsState(if (on) pal.accent.copy(alpha = if (dark) .30f else .22f) else Color.Transparent, label = "bg")
                val fg by animateColorAsState(if (on) pal.accent else pal.muted, label = "fg")
                Column(
                    Modifier
                        .weight(1f)
                        .clip(RoundedCornerShape(26.dp))
                        .background(bg)
                        .then(if (on) Modifier.border(1.dp, pal.accent.copy(alpha = .35f), RoundedCornerShape(26.dp)) else Modifier)
                        .clickable(interactionSource = MutableInteractionSource(), indication = null) { onSelect(i) }
                        .padding(vertical = 8.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                ) {
                    Icon(t.icon, contentDescription = t.label, tint = fg, modifier = Modifier.size(24.dp))
                    Text(t.label, color = fg, fontSize = 11.sp, fontWeight = if (on) FontWeight.Bold else FontWeight.Medium)
                }
            }
        }
    }
}
