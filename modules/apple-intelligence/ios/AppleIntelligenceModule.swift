import ExpoModulesCore
import Foundation
import WidgetKit

#if canImport(FoundationModels)
import FoundationModels
#endif

private let WIDGET_APP_GROUP = "group.com.trent.prep"
private let WIDGET_STATE_KEY = "widget_state"

/// Bridges Apple's on-device FoundationModels framework (iOS 26+) to React Native.
///
/// Gracefully reports `isAvailable() == false` on:
///   • iOS < 26
///   • Devices where Apple Intelligence is disabled or not supported
///   • Simulators without model assets
///
/// The JS layer should check `isAvailable()` before calling generation methods.
public class AppleIntelligenceModule: Module {

  // MARK: - Module definition

  public func definition() -> ModuleDefinition {
    Name("AppleIntelligence")

    AsyncFunction("isAvailable") { () -> Bool in
      return Self.computeAvailability().available
    }

    AsyncFunction("availability") { () -> [String: Any] in
      let info = Self.computeAvailability()
      return [
        "available": info.available,
        "reason": info.reason ?? NSNull(),
      ]
    }

    AsyncFunction("generateCards") { (topicTitle: String, contextText: String, count: Int) async throws -> [[String: String]] in
      #if canImport(FoundationModels)
      if #available(iOS 26.0, *) {
        return try await Self.generateCardsImpl(topicTitle: topicTitle, contextText: contextText, count: count)
      }
      #endif
      throw AppleIntelligenceError.unavailable("FoundationModels requires iOS 26 or later.")
    }

    AsyncFunction("generateScenario") { (topicTitle: String, difficulty: String) async throws -> String in
      #if canImport(FoundationModels)
      if #available(iOS 26.0, *) {
        return try await Self.generateScenarioImpl(topicTitle: topicTitle, difficulty: difficulty)
      }
      #endif
      throw AppleIntelligenceError.unavailable("FoundationModels requires iOS 26 or later.")
    }

    AsyncFunction("summarizeSession") { (topicTitle: String, note: String, minutes: Double) async throws -> String in
      #if canImport(FoundationModels)
      if #available(iOS 26.0, *) {
        return try await Self.summarizeSessionImpl(topicTitle: topicTitle, note: note, minutes: minutes)
      }
      #endif
      throw AppleIntelligenceError.unavailable("FoundationModels requires iOS 26 or later.")
    }

    AsyncFunction("generateDistractors") { (topicTitle: String, question: String, correctAnswer: String, count: Int) async throws -> [String] in
      #if canImport(FoundationModels)
      if #available(iOS 26.0, *) {
        return try await Self.generateDistractorsImpl(topicTitle: topicTitle, question: question, correctAnswer: correctAnswer, count: count)
      }
      #endif
      throw AppleIntelligenceError.unavailable("FoundationModels requires iOS 26 or later.")
    }

    // MARK: - Widget bridge (not AI-related, but shares the same module plumbing)

    Function("updateWidgetData") { (json: String) -> Bool in
      guard let defaults = UserDefaults(suiteName: WIDGET_APP_GROUP) else { return false }
      defaults.set(json, forKey: WIDGET_STATE_KEY)
      if #available(iOS 14.0, *) {
        WidgetCenter.shared.reloadAllTimelines()
      }
      return true
    }
  }

  // MARK: - Availability

  private struct AvailabilityInfo {
    let available: Bool
    let reason: String?
  }

  private static func computeAvailability() -> AvailabilityInfo {
    #if canImport(FoundationModels)
    if #available(iOS 26.0, *) {
      let model = SystemLanguageModel.default
      switch model.availability {
      case .available:
        return AvailabilityInfo(available: true, reason: nil)
      case .unavailable(let reason):
        return AvailabilityInfo(available: false, reason: String(describing: reason))
      @unknown default:
        return AvailabilityInfo(available: false, reason: "unknown")
      }
    } else {
      return AvailabilityInfo(available: false, reason: "iOS < 26")
    }
    #else
    return AvailabilityInfo(available: false, reason: "FoundationModels framework not available in this build")
    #endif
  }

  // MARK: - Generation implementations (iOS 26+ only)

  #if canImport(FoundationModels)

  @available(iOS 26.0, *)
  private static func makeSession(instructions: String) -> LanguageModelSession {
    return LanguageModelSession(
      model: SystemLanguageModel.default,
      instructions: Instructions(instructions)
    )
  }

  @available(iOS 26.0, *)
  private static func generateCardsImpl(topicTitle: String, contextText: String, count: Int) async throws -> [[String: String]] {
    let safeCount = max(1, min(count, 15))

    let instructions = """
    You are a clinical drill instructor for EMS (emergency medical services) providers.
    Generate accurate, terse flashcards for protocol review. Answers must be specific
    (actual doses, numbers, criteria) — no hedging, no "consult your protocol." If the
    question asks for a dose and the dose depends on weight, state the per-kg formula.
    Do not invent protocol numbers that aren't commonly accepted clinical practice.
    """

    let prompt: String
    if contextText.trimmingCharacters(in: .whitespaces).isEmpty {
      prompt = "Generate \(safeCount) distinct drill flashcards for the EMS topic: \(topicTitle)."
    } else {
      prompt = """
      Generate \(safeCount) distinct drill flashcards for the EMS topic: \(topicTitle).
      Ground every answer in this source material:
      ---
      \(contextText.prefix(4000))
      ---
      """
    }

    let session = makeSession(instructions: instructions)
    let response = try await session.respond(
      to: Prompt(prompt),
      generating: PrepGeneratedDeck.self
    )

    return response.content.cards.map { ["q": $0.q, "a": $0.a] }
  }

  @available(iOS 26.0, *)
  private static func generateScenarioImpl(topicTitle: String, difficulty: String) async throws -> String {
    let instructions = """
    You author short, realistic prehospital EMS scenarios for drill. One vivid paragraph
    (~120 words). Set the scene, present vitals, and end with a concrete decision point
    the responder must make. Do not include the answer. Do not break character.
    """

    let prompt = "Write a \(difficulty)-difficulty scenario centered on: \(topicTitle)."

    let session = makeSession(instructions: instructions)
    let response = try await session.respond(to: Prompt(prompt))
    return response.content
  }

  @available(iOS 26.0, *)
  private static func generateDistractorsImpl(topicTitle: String, question: String, correctAnswer: String, count: Int) async throws -> [String] {
    let safeCount = max(1, min(count, 5))

    let instructions = """
    You are an EMS exam question writer. Given a flashcard Q/A, generate plausible
    WRONG answers (distractors) that a student might reasonably pick if they
    half-remembered the topic. Rules:
      • Each distractor must be distinct from the correct answer and from the others.
      • Distractors should be specific and confident (not "consult your protocol").
      • Aim for a MIX of difficulty: at least one should be subtly wrong (a close
        miss — e.g. slightly wrong dose, adjacent drug, similar condition), and
        at least one clearly wrong but plausible to a novice.
      • Never repeat the correct answer in different words.
      • Keep each distractor under 30 words, no preamble.
    """

    let prompt = """
    Topic: \(topicTitle)
    Question: \(question)
    CORRECT answer: \(correctAnswer)

    Generate exactly \(safeCount) wrong-but-plausible distractor answers.
    """

    let session = makeSession(instructions: instructions)
    let response = try await session.respond(
      to: Prompt(prompt),
      generating: PrepDistractorSet.self
    )
    return Array(response.content.distractors.prefix(safeCount))
  }

  @available(iOS 26.0, *)
  private static func summarizeSessionImpl(topicTitle: String, note: String, minutes: Double) async throws -> String {
    let instructions = """
    You summarize an EMT's study session in one motivating, specific sentence — never
    longer than 25 words. Reference the topic and (if present) what they wrote in their note.
    No emojis. No exclamation marks. Tone: calm, professional, respectful.
    """

    let prompt = """
    Topic: \(topicTitle)
    Minutes studied: \(Int(minutes))
    User's note: \(note.isEmpty ? "(none)" : note)
    """

    let session = makeSession(instructions: instructions)
    let response = try await session.respond(to: Prompt(prompt))
    return response.content
  }

  #endif
}

enum AppleIntelligenceError: Error, LocalizedError {
  case unavailable(String)

  var errorDescription: String? {
    switch self {
    case .unavailable(let reason): return reason
    }
  }
}

// @Generable types must live at file scope, not nested in a class — the macro
// expansion synthesizes separate files that need top-level visibility.
#if canImport(FoundationModels)
@available(iOS 26.0, *)
@Generable
struct PrepGeneratedCard {
  @Guide(description: "Terse question, 5-20 words, phrased as a drill-style prompt.")
  let q: String
  @Guide(description: "Precise answer, 5-40 words. State the answer directly, no preamble.")
  let a: String
}

@available(iOS 26.0, *)
@Generable
struct PrepGeneratedDeck {
  @Guide(description: "A set of drill flashcards.")
  let cards: [PrepGeneratedCard]
}

@available(iOS 26.0, *)
@Generable
struct PrepDistractorSet {
  @Guide(description: "Plausible but incorrect answer choices for a multiple-choice question.")
  let distractors: [String]
}
#endif
