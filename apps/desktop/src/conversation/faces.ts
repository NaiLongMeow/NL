/**
 * The faces of a mood scale (UI design note, section 4.13): a Scale of 1 to
 * 5 can show faces from the icon set instead of numbers, from a frown to a
 * grin. The question card and the pet's small card both draw them.
 */

import { FaceExpressionless, FaceGrinning, FaceNeutral, FaceSlightlyFrowning, FaceSlightlySmiling, type LucideIcon } from "lucide-react";
import type { ScaleQuestion } from "./model";

const FACES: readonly LucideIcon[] = [FaceSlightlyFrowning, FaceExpressionless, FaceNeutral, FaceSlightlySmiling, FaceGrinning];

/** A scale shows faces only when the character asked for them and it runs from 1 to 5. */
export function hasFaces(question: ScaleQuestion): boolean {
  return question.faces === true && question.from === 1 && question.to === 5;
}

/** The face of a value from 1 to 5 on a scale that has faces. */
export function faceFor(value: number): LucideIcon {
  return FACES[value - 1] ?? FaceNeutral;
}
