/** Device-independent input. Keyboard, touch joystick and test drivers all produce this. */
export interface PlayerInput {
  moveX: number; // -1..1
  moveY: number; // -1..1
  skill: boolean; // edge-triggered: true for one step when pressed
}

export const NO_INPUT: PlayerInput = Object.freeze({ moveX: 0, moveY: 0, skill: false });
