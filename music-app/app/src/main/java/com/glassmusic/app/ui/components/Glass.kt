package com.glassmusic.app.ui.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.glassmusic.app.ui.theme.LocalIsDark
import dev.chrisbanes.haze.HazeState
import dev.chrisbanes.haze.HazeStyle
import dev.chrisbanes.haze.HazeTint
import dev.chrisbanes.haze.hazeEffect

/** Цвет стеклянной заливки в зависимости от темы. */
@Composable
fun glassFill(): Color =
    if (LocalIsDark.current) Color.White.copy(alpha = 0.08f) else Color.White.copy(alpha = 0.55f)

@Composable
fun glassBorder(): BorderStroke {
    val c = if (LocalIsDark.current) Color.White.copy(alpha = 0.18f) else Color.White.copy(alpha = 0.9f)
    return BorderStroke(1.dp, c)
}

/** Фон приложения: градиент и цветные «пятна», сквозь которые красиво просвечивает стекло. */
@Composable
fun AppBackground(modifier: Modifier = Modifier, content: @Composable BoxScope.() -> Unit) {
    val dark = LocalIsDark.current
    val base = MaterialTheme.colorScheme.background
    val blobA = if (dark) Color(0xFF6D4AFF).copy(alpha = 0.45f) else Color(0xFFB69CFF).copy(alpha = 0.6f)
    val blobB = if (dark) Color(0xFF00B7D6).copy(alpha = 0.35f) else Color(0xFF7AD7F0).copy(alpha = 0.55f)
    val blobC = if (dark) Color(0xFFFF4F9A).copy(alpha = 0.28f) else Color(0xFFFFA0C8).copy(alpha = 0.5f)
    Box(
        modifier
            .fillMaxSize()
            .background(base)
            .drawBehind {
                drawRect(
                    Brush.radialGradient(
                        listOf(blobA, Color.Transparent),
                        center = Offset(size.width * 0.15f, size.height * 0.12f),
                        radius = size.width * 0.9f,
                    ),
                )
                drawRect(
                    Brush.radialGradient(
                        listOf(blobB, Color.Transparent),
                        center = Offset(size.width * 0.95f, size.height * 0.45f),
                        radius = size.width * 0.8f,
                    ),
                )
                drawRect(
                    Brush.radialGradient(
                        listOf(blobC, Color.Transparent),
                        center = Offset(size.width * 0.2f, size.height * 0.9f),
                        radius = size.width * 0.85f,
                    ),
                )
            },
        content = content,
    )
}

/** Лёгкая стеклянная карточка для контента (без тяжёлого blur, чтобы списки не тормозили). */
@Composable
fun GlassCard(
    modifier: Modifier = Modifier,
    shape: Shape = RoundedCornerShape(20.dp),
    content: @Composable BoxScope.() -> Unit,
) {
    Box(
        modifier
            .clip(shape)
            .background(glassFill())
            .border(glassBorder(), shape),
        content = content,
    )
}

/**
 * Панель с настоящим размытием того, что находится под ней (нижнее меню, мини-плеер).
 * [blur] — сила размытия из настроек профиля.
 */
@Composable
fun Modifier.glassPanel(
    hazeState: HazeState,
    blur: Dp,
    shape: Shape,
): Modifier {
    val dark = LocalIsDark.current
    val tint = if (dark) Color(0xFF14121F).copy(alpha = 0.45f) else Color.White.copy(alpha = 0.5f)
    return this
        .clip(shape)
        .hazeEffect(state = hazeState) {
            style = HazeStyle(
                backgroundColor = if (dark) Color(0xFF0B0A14) else Color(0xFFF3F1FA),
                tint = HazeTint(tint),
                blurRadius = blur,
            )
        }
        .border(glassBorder(), shape)
}
