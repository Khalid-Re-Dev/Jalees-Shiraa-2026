// Educational contracts extracted from the original schema; no CMS runtime dependency.
export interface Mentor {
  id: string;
  name: string;
  specialty: string;
  bio: string;
  approach: string;
  source: string;
  symbol: string;
  tone: 'orange' | 'teal' | 'rose';
}

export interface LiteraryText {
  id: string;
  title: string;
  author: string;
  genre: 'poetry' | 'prose';
  content: string;
  source: string;
  activity: string;
  stages: {
    question: string;
    hint: string;
    strongHint: string;
    explanation: string;
    id?: string | null;
  }[];
}

export interface LearningSession {
  id: string;
  owner: string;
  mode?: string | null;
  mentor: string | Mentor;
  literaryText?: (string | null) | LiteraryText;
  title: string;
  textSnapshot: string;
  level: 'foundation' | 'advanced';
  goal: 'explore' | 'practice';
  assistance?: ('guided' | 'independent') | null;
  readingNotes?: string | null;
  transfer?: {
    title?: string | null;
    text?: string | null;
    source?: string | null;
    question?: string | null;
    response?: string | null;
    evidence?: string | null;
    beforeConfidence?: number | null;
    afterConfidence?: number | null;
  };
  answers: {
    response: string;
    evidence?: string | null;
    help: number;
    question?: string | null;
    attempts?: number | null;
    id?: string | null;
  }[];
}

export interface MentorProfile {
  id: string;
  title: string;
  slug: string;
  mentor: string | Mentor;
  fullName?: string | null;
  era?: string | null;
  biography?: string | null;
  significance?: string | null;
  methodSummary?: string | null;
  dialogueStyle?: string | null;
  suitableTopics?: string | null;
  suitableTexts?: (string | LiteraryText)[] | null;
  works?:
    | {
        title: string;
        description?: string | null;
        id?: string | null;
      }[]
    | null;
  stageQuestions: {
    foundation: string;
    advanced: string;
    id?: string | null;
  }[];
  sources?:
    | {
        label: string;
        citation: string;
        url?: string | null;
        id?: string | null;
      }[]
    | null;
}

export interface StudyGuide {
  id: string;
  title: string;
  literaryText: string | LiteraryText;
  context: string;
  glossary?:
    | {
        word: string;
        meaning: string;
        id?: string | null;
      }[]
    | null;
  misconceptions?:
    | {
        stage: number;
        phrase: string;
        followUp: string;
        id?: string | null;
      }[]
    | null;
  transferTitle: string;
  transferText: string;
  transferSource: string;
  transferQuestion: string;
  transferReading: string;
  sources?:
    | {
        label: string;
        citation: string;
        url?: string | null;
        id?: string | null;
      }[]
    | null;
}

export interface DebateTopic {
  id: string;
  title: string;
  issue: string;
  literaryText: string | LiteraryText;
  agreement: string;
  openQuestion: string;
  rounds: {
    title: string;
    question: string;
    contributions: {
      mentor: string | Mentor;
      claim: string;
      evidence: string;
      reply: string;
      id?: string | null;
    }[];
    clarification: string;
    counterReading: string;
    id?: string | null;
  }[];
  sources?:
    | {
        label: string;
        citation: string;
        url?: string | null;
        id?: string | null;
      }[]
    | null;
}
