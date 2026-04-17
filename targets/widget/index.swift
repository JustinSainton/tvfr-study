import WidgetKit
import SwiftUI

// MARK: - Data shape

/// Shared data persisted by the main app into the App Group UserDefaults.
/// Kept deliberately small — just what the widget needs to render.
struct PrepWidgetData: Codable {
    var streak: Int = 0
    var staleCount: Int = 0
    var crownCount: Int = 0
    var totalMinutes: Int = 0
    var upNextTitle: String = ""

    static let empty = PrepWidgetData()

    static func load() -> PrepWidgetData {
        let defaults = UserDefaults(suiteName: "group.com.trent.prep")
        guard let raw = defaults?.string(forKey: "widget_state") else { return .empty }
        guard let data = raw.data(using: .utf8),
              let decoded = try? JSONDecoder().decode(PrepWidgetData.self, from: data) else {
            return .empty
        }
        return decoded
    }
}

// MARK: - Timeline

struct PrepEntry: TimelineEntry {
    let date: Date
    let data: PrepWidgetData
}

struct PrepProvider: TimelineProvider {
    func placeholder(in context: Context) -> PrepEntry {
        PrepEntry(date: Date(), data: .empty)
    }

    func getSnapshot(in context: Context, completion: @escaping (PrepEntry) -> Void) {
        completion(PrepEntry(date: Date(), data: PrepWidgetData.load()))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<PrepEntry>) -> Void) {
        let entry = PrepEntry(date: Date(), data: PrepWidgetData.load())
        // Refresh once per hour in case the app hasn't pushed an update (e.g. decay)
        let next = Calendar.current.date(byAdding: .hour, value: 1, to: Date()) ?? Date().addingTimeInterval(3600)
        completion(Timeline(entries: [entry], policy: .after(next)))
    }
}

// MARK: - Views

struct PrepWidgetView: View {
    let entry: PrepEntry
    @Environment(\.widgetFamily) var family

    var body: some View {
        switch family {
        case .systemSmall:
            smallView
        case .systemMedium:
            mediumView
        default:
            smallView
        }
    }

    private var gold: Color { Color(red: 0.84, green: 0.72, blue: 0.44) }
    private var textPrimary: Color { Color(red: 0.96, green: 0.95, blue: 0.93) }
    private var textSecondary: Color { Color(red: 0.61, green: 0.63, blue: 0.66) }

    var smallView: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack(spacing: 4) {
                Image(systemName: "flame.fill")
                    .foregroundColor(entry.data.streak > 0 ? gold : textSecondary)
                    .font(.system(size: 12, weight: .bold))
                Text("\(entry.data.streak)d")
                    .foregroundColor(textPrimary)
                    .font(.system(size: 14, weight: .semibold))
            }
            Spacer()
            VStack(alignment: .leading, spacing: 2) {
                Text("STALE")
                    .tracking(0.8)
                    .foregroundColor(textSecondary)
                    .font(.system(size: 10, weight: .medium))
                Text("\(entry.data.staleCount)")
                    .foregroundColor(entry.data.staleCount > 0 ? .init(red: 0.78, green: 0.27, blue: 0.19) : textPrimary)
                    .font(.system(size: 34, weight: .bold, design: .monospaced))
            }
            if !entry.data.upNextTitle.isEmpty {
                Text(entry.data.upNextTitle)
                    .foregroundColor(gold)
                    .font(.system(size: 10, weight: .medium))
                    .lineLimit(2)
            }
        }
        .padding(12)
        .containerBackground(for: .widget) {
            Color(red: 0.09, green: 0.10, blue: 0.11)
        }
    }

    var mediumView: some View {
        HStack(spacing: 16) {
            VStack(alignment: .leading, spacing: 6) {
                HStack(spacing: 4) {
                    Image(systemName: "flame.fill")
                        .foregroundColor(entry.data.streak > 0 ? gold : textSecondary)
                        .font(.system(size: 11, weight: .bold))
                    Text("\(entry.data.streak) day streak")
                        .foregroundColor(textPrimary)
                        .font(.system(size: 12, weight: .medium))
                }
                Spacer()
                Text("STALE")
                    .tracking(0.8)
                    .foregroundColor(textSecondary)
                    .font(.system(size: 10, weight: .medium))
                Text("\(entry.data.staleCount)")
                    .foregroundColor(entry.data.staleCount > 0 ? .init(red: 0.78, green: 0.27, blue: 0.19) : textPrimary)
                    .font(.system(size: 44, weight: .bold, design: .monospaced))
            }
            Spacer()
            VStack(alignment: .trailing, spacing: 6) {
                Text("UP NEXT")
                    .tracking(0.8)
                    .foregroundColor(textSecondary)
                    .font(.system(size: 10, weight: .medium))
                Text(entry.data.upNextTitle.isEmpty ? "Open app" : entry.data.upNextTitle)
                    .foregroundColor(gold)
                    .font(.system(size: 14, weight: .semibold))
                    .lineLimit(3)
                    .multilineTextAlignment(.trailing)
                Spacer()
                HStack(spacing: 12) {
                    statBlock(label: "CROWN", value: "\(entry.data.crownCount)")
                    statBlock(label: "HOURS", value: "\(entry.data.totalMinutes / 60)")
                }
            }
        }
        .padding(14)
        .containerBackground(for: .widget) {
            Color(red: 0.09, green: 0.10, blue: 0.11)
        }
    }

    @ViewBuilder
    private func statBlock(label: String, value: String) -> some View {
        VStack(alignment: .trailing, spacing: 1) {
            Text(label)
                .tracking(0.8)
                .foregroundColor(textSecondary)
                .font(.system(size: 9, weight: .medium))
            Text(value)
                .foregroundColor(textPrimary)
                .font(.system(size: 14, weight: .semibold, design: .monospaced))
        }
    }
}

// MARK: - Widget

@main
struct PrepWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(
            kind: "PrepWidget",
            provider: PrepProvider()
        ) { entry in
            PrepWidgetView(entry: entry)
        }
        .configurationDisplayName("Prep")
        .description("Your EMS protocol readiness at a glance.")
        .supportedFamilies([.systemSmall, .systemMedium])
    }
}

#Preview(as: .systemSmall) {
    PrepWidget()
} timeline: {
    PrepEntry(date: .now, data: PrepWidgetData(streak: 5, staleCount: 3, crownCount: 2, totalMinutes: 240, upNextTitle: "Pediatric Airway"))
}
