package expo.modules.appleintelligence

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.exception.Exceptions

/**
 * Android stub. Apple Foundation Models is iOS-only; this module reports
 * unavailable on Android so the TypeScript layer can gracefully fall back.
 */
class AppleIntelligenceModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("AppleIntelligence")

    AsyncFunction("isAvailable") {
      return@AsyncFunction false
    }

    AsyncFunction("availability") {
      return@AsyncFunction mapOf(
        "available" to false,
        "reason" to "Android is not supported"
      )
    }

    AsyncFunction("generateCards") { _: String, _: String, _: Int ->
      throw Exceptions.UnsupportedOperationException("Apple Intelligence is iOS-only")
    }

    AsyncFunction("generateScenario") { _: String, _: String ->
      throw Exceptions.UnsupportedOperationException("Apple Intelligence is iOS-only")
    }

    AsyncFunction("summarizeSession") { _: String, _: String, _: Double ->
      throw Exceptions.UnsupportedOperationException("Apple Intelligence is iOS-only")
    }

    AsyncFunction("generateDistractors") { _: String, _: String, _: String, _: Int ->
      throw Exceptions.UnsupportedOperationException("Apple Intelligence is iOS-only")
    }

    Function("updateWidgetData") { _: String ->
      return@Function false
    }
  }
}
