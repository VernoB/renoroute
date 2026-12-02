export type StudioPhase = 'room' | 'describe' | 'questions' | 'results';

export type StudioMachine = {
  phase: StudioPhase;
  room: string | null;
  photoIds: string[];
  brief: string;
  imageCount: number;
};

export function initialStudioMachine(): StudioMachine {
  return { phase: 'room', room: null, photoIds: [], brief: '', imageCount: 2 };
}

export function chooseRoom(
  state: StudioMachine,
  room: string,
  photoIds: readonly string[],
): StudioMachine {
  const photos = photoIds.slice(0, 3);
  if (!room || photos.length < 1) {
    return state;
  }
  return { ...state, phase: 'describe', room, photoIds: [...photos] };
}

export function setBrief(state: StudioMachine, brief: string): StudioMachine {
  return { ...state, brief: brief.slice(0, 1500) };
}

export function advanceToQuestions(state: StudioMachine): StudioMachine {
  if (state.phase !== 'describe' || state.brief.trim().length === 0) {
    return state;
  }
  return { ...state, phase: 'questions' };
}

export function skipQuestions(state: StudioMachine): StudioMachine {
  if (state.phase !== 'questions') {
    return state;
  }
  return { ...state, phase: 'results' };
}

export function showResults(state: StudioMachine): StudioMachine {
  if (state.phase !== 'questions' && state.phase !== 'results') {
    return state;
  }
  return { ...state, phase: 'results' };
}

export function setImageCount(state: StudioMachine, count: number): StudioMachine {
  const imageCount = count < 1 ? 1 : count > 3 ? 3 : Math.floor(count);
  return { ...state, imageCount };
}
