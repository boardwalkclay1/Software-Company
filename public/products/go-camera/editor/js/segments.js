/**
 * GO TIME STUDIO - CLIP SEGMENTS
 * Go Time Software
 *
 * A video edit is an ordered list of { start, end } ranges
 * in source seconds. These functions never mutate their input.
 */

export const MIN_SEGMENT = 0.1;

export function createSegments(duration) {
  return [{ start: 0, end: duration }];
}

/** Index of the segment containing time, or -1 inside a removed gap. */
export function indexAt(segments, time) {
  return segments.findIndex((segment, index) =>
    time >= segment.start &&
    (time < segment.end || (index === segments.length - 1 && time <= segment.end))
  );
}

/** Segment to play from the given time: the one containing it, or the next one. */
export function indexFrom(segments, time) {
  const index = segments.findIndex(segment => time < segment.end - MIN_SEGMENT / 2);
  return index < 0 ? 0 : index;
}

function requireIndex(segments, time) {
  const index = indexAt(segments, time);
  if (index < 0) throw new Error("Move the playhead inside a clip first.");
  return index;
}

export function splitSegments(segments, time) {
  const index = requireIndex(segments, time);
  const { start, end } = segments[index];

  if (time - start < MIN_SEGMENT || end - time < MIN_SEGMENT) {
    throw new Error("Move the playhead further from the clip edge to split.");
  }

  return segments.toSpliced(index, 1, { start, end: time }, { start: time, end });
}

export function removeSegment(segments, index) {
  if (!Number.isInteger(index) || !segments[index]) {
    throw new Error("That clip number does not exist.");
  }

  if (segments.length === 1) {
    throw new Error("A video needs at least one clip.");
  }

  return segments.toSpliced(index, 1);
}

export function trimSegment(segments, time, edge) {
  const index = requireIndex(segments, time);
  const segment = { ...segments[index], [edge]: time };

  if (segment.end - segment.start < MIN_SEGMENT) {
    throw new Error("That trim would leave the clip empty.");
  }

  return segments.toSpliced(index, 1, segment);
}

export function totalLength(segments) {
  return segments.reduce((sum, { start, end }) => sum + end - start, 0);
}
