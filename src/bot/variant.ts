/**
 * Tandem chess for Fairy-Stockfish: crazyhouse, except that captures do not go to the
 * capturer's own hand and pawns do not promote. `twoBoards` tells the
 * engine that pieces may arrive from elsewhere, so a check that a drop could block is not mate. The engine leaves a pawn standing on the last
 * row, where the real rules remove it. It only looks that way inside the engine's search:
 * every move starts from the real position.
 */
export const VARIANT_INI = `[tandem:crazyhouse]
capturesToHand = false
twoBoards = true
dropPromoted = false
promotionPieceTypes = -
mandatoryPawnPromotion = false
`;
