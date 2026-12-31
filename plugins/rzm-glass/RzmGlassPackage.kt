package com.nataa.zyx.rzmglass

import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.PorterDuff
import android.graphics.PorterDuffXfermode
import android.graphics.RenderEffect
import android.graphics.RenderNode
import android.graphics.Shader
import android.os.Build
import android.view.View
import android.view.ViewTreeObserver
import com.facebook.react.ReactPackage
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.uimanager.SimpleViewManager
import com.facebook.react.uimanager.ThemedReactContext
import com.facebook.react.uimanager.ViewManager
import com.facebook.react.uimanager.annotations.ReactProp
import com.facebook.react.views.view.ReactViewGroup
import com.facebook.react.views.view.ReactViewManager
import java.lang.ref.WeakReference

// Only the mounted Home screen contributes a backdrop. No screen pixels leave the device.
private object HomeBackdrop {
  var source: WeakReference<HomeCaptureView>? = null
  var overlay: WeakReference<HomeGlassView>? = null
}

private class HomeCaptureView(context: Context) : ReactViewGroup(context) {
  var recording: RenderNode? = null
    private set
  private val scrollListener = ViewTreeObserver.OnScrollChangedListener {
    // A nested ScrollView can update its own RenderNode without re-recording
    // this parent; refresh the captured content and the glass as it moves.
    invalidate()
    HomeBackdrop.overlay?.get()?.invalidate()
  }

  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    HomeBackdrop.source = WeakReference(this)
    viewTreeObserver.addOnScrollChangedListener(scrollListener)
  }

  override fun onDetachedFromWindow() {
    if (viewTreeObserver.isAlive) viewTreeObserver.removeOnScrollChangedListener(scrollListener)
    if (HomeBackdrop.source?.get() === this) HomeBackdrop.source = null
    recording = null
    super.onDetachedFromWindow()
  }

  override fun dispatchDraw(canvas: Canvas) {
    if (Build.VERSION.SDK_INT < 31 || !canvas.isHardwareAccelerated || width <= 0 || height <= 0) {
      super.dispatchDraw(canvas)
      return
    }
    val node = recording ?: RenderNode("RzmHomeBackdrop").also { recording = it }
    node.setPosition(0, 0, width, height)
    val recordedCanvas = node.beginRecording()
    try {
      super.dispatchDraw(recordedCanvas)
    } finally {
      node.endRecording()
    }
    canvas.drawRenderNode(node)
    HomeBackdrop.overlay?.get()?.postInvalidateOnAnimation()
  }
}

private class HomeGlassView(context: Context) : View(context) {
  private var backdrop: RenderNode? = null
  private var strongBlur: RenderNode? = null
  private var softBlur: RenderNode? = null
  private val mask = Paint(Paint.ANTI_ALIAS_FLAG)
  private val maskBlend = PorterDuffXfermode(PorterDuff.Mode.DST_IN)
  private val sourcePosition = IntArray(2)
  private val glassPosition = IntArray(2)
  private var maskHeight = 0
  private var softMask: LinearGradient? = null
  private var strongMask: LinearGradient? = null
  var foundationColor: Int = Color.BLACK
    set(value) {
      if (field != value) {
        field = value
        invalidate()
      }
    }

  init {
    setWillNotDraw(false)
    isClickable = false
  }

  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    HomeBackdrop.overlay = WeakReference(this)
  }

  override fun onDetachedFromWindow() {
    if (HomeBackdrop.overlay?.get() === this) HomeBackdrop.overlay = null
    backdrop = null
    strongBlur = null
    softBlur = null
    super.onDetachedFromWindow()
  }

  override fun onDraw(canvas: Canvas) {
    super.onDraw(canvas)
    if (Build.VERSION.SDK_INT < 31 || !canvas.isHardwareAccelerated || width <= 0 || height <= 0) return
    val source = HomeBackdrop.source?.get() ?: return
    val content = source.recording ?: return
    if (!content.hasDisplayList()) return

    val page = backdrop ?: RenderNode("RzmHomePage").also { backdrop = it }
    page.setPosition(0, 0, width, height)
    val recordingCanvas = page.beginRecording()
    try {
      // Include the page beneath transparent text and card gaps. Without this,
      // sharp letters from the original list can show through their blurred copy.
      recordingCanvas.drawColor(foundationColor)
      // Both views are children of Home; compensate for any change in their window positions.
      source.getLocationOnScreen(sourcePosition)
      getLocationOnScreen(glassPosition)
      recordingCanvas.translate((sourcePosition[0] - glassPosition[0]).toFloat(), (sourcePosition[1] - glassPosition[1]).toFloat())
      recordingCanvas.drawRenderNode(content)
    } finally {
      page.endRecording()
    }

    // A light blur bridges the strong glass and the clear page. Crossfading the
    // two blurred copies avoids a sudden mix of sharp letters and a blur halo.
    val soft = softBlur ?: RenderNode("RzmHomeSoftGlass").also { softBlur = it }
    soft.setRenderEffect(RenderEffect.createBlurEffect(6f, 6f, Shader.TileMode.CLAMP))
    soft.setPosition(0, 0, (width + 1) / 2, (height + 1) / 2)
    val softCanvas = soft.beginRecording()
    try {
      softCanvas.scale(0.5f, 0.5f)
      softCanvas.drawRenderNode(page)
    } finally {
      soft.endRecording()
    }

    val strong = strongBlur ?: RenderNode("RzmHomeStrongGlass").also { strongBlur = it }
    strong.setRenderEffect(RenderEffect.createBlurEffect(45f, 45f, Shader.TileMode.CLAMP))
    strong.setPosition(0, 0, width, height)
    val strongCanvas = strong.beginRecording()
    try {
      strongCanvas.drawRenderNode(page)
    } finally {
      strong.endRecording()
    }

    if (maskHeight != height || softMask == null || strongMask == null) {
      val fade = intArrayOf(
        Color.WHITE, Color.WHITE, Color.argb(245, 255, 255, 255), Color.argb(217, 255, 255, 255),
        Color.argb(166, 255, 255, 255), Color.argb(94, 255, 255, 255), Color.argb(26, 255, 255, 255), Color.TRANSPARENT
      )
      // A curved fade eases both ends of the transition so neither blur layer
      // introduces a visible horizontal edge at the profile's lower boundary.
      softMask = LinearGradient(0f, 0f, 0f, height.toFloat(), fade, floatArrayOf(0f, 0.46f, 0.58f, 0.70f, 0.80f, 0.90f, 0.97f, 1f), Shader.TileMode.CLAMP)
      strongMask = LinearGradient(0f, 0f, 0f, height.toFloat(), fade, floatArrayOf(0f, 0.25f, 0.38f, 0.52f, 0.67f, 0.82f, 0.94f, 1f), Shader.TileMode.CLAMP)
      maskHeight = height
    }
    drawFaded(canvas, soft, softMask!!, 2f)
    drawFaded(canvas, strong, strongMask!!, 1f)
  }

  private fun drawFaded(canvas: Canvas, node: RenderNode, gradient: LinearGradient, scale: Float) {
    val layer = canvas.saveLayer(0f, 0f, width.toFloat(), height.toFloat(), null)
    val scaled = canvas.save()
    canvas.scale(scale, scale)
    canvas.drawRenderNode(node)
    canvas.restoreToCount(scaled)
    mask.shader = gradient
    mask.xfermode = maskBlend
    canvas.drawRect(0f, 0f, width.toFloat(), height.toFloat(), mask)
    mask.xfermode = null
    canvas.restoreToCount(layer)
  }
}

private class HomeCaptureManager : ReactViewManager() {
  override fun getName() = "RzmHomeCapture"
  override fun createViewInstance(context: ThemedReactContext): ReactViewGroup = HomeCaptureView(context)
}

private class HomeGlassManager : SimpleViewManager<HomeGlassView>() {
  override fun getName() = "RzmHomeGlass"
  override fun createViewInstance(context: ThemedReactContext) = HomeGlassView(context)

  @ReactProp(name = "foundationColor", customType = "Color")
  fun setFoundationColor(view: HomeGlassView, color: Int?) {
    view.foundationColor = color ?: Color.BLACK
  }
}

class RzmGlassPackage : ReactPackage {
  override fun createViewManagers(reactContext: ReactApplicationContext): List<ViewManager<*, *>> =
    listOf(HomeCaptureManager(), HomeGlassManager())
}
