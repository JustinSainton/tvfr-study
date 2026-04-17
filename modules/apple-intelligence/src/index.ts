import { NativeModule, requireNativeModule } from 'expo';

export type Flashcard = { q: string; a: string };

export type Availability = {
  available: boolean;
  reason: string | null;
};

declare class AppleIntelligenceNative extends NativeModule {
  isAvailable(): Promise<boolean>;
  availability(): Promise<Availability>;
  generateCards(topicTitle: string, contextText: string, count: number): Promise<Flashcard[]>;
  generateScenario(topicTitle: string, difficulty: 'easy' | 'medium' | 'hard'): Promise<string>;
  summarizeSession(topicTitle: string, note: string, minutes: number): Promise<string>;
  generateDistractors(topicTitle: string, question: string, correctAnswer: string, count: number): Promise<string[]>;
  updateWidgetData(json: string): boolean;
}

export default requireNativeModule<AppleIntelligenceNative>('AppleIntelligence');
