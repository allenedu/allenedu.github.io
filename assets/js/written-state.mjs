export const writtenDraftLimit = 6000;
export const writtenKey = id => "allen-written-v1-" + id;
export const writtenReviewId = id => "practice-written--" + id;

export function readWritten(exercise, saved) {
  const selected = new Set(Array.isArray(saved?.selected) ? saved.selected : []);
  return {
    draft: typeof saved?.draft === "string" ? saved.draft.slice(0, writtenDraftLimit) : "",
    selected: exercise.parts.flatMap(part => part.marks.map(mark => mark.id).filter(id => selected.has(id))),
    revealed: saved?.revealed === true,
    assessed: saved?.assessed === true
  };
}

export function writtenReport(exercise, selected) {
  const checked = new Set(selected);
  const items = exercise.parts.map(part => ({
    part,
    missed: part.marks.filter(mark => !checked.has(mark.id))
  }));
  const total = exercise.parts.reduce((sum, part) => sum + part.marks.length, 0);
  return {
    score: total - items.reduce((sum, item) => sum + item.missed.length, 0),
    total,
    needs: items.filter(item => item.missed.length)
  };
}
