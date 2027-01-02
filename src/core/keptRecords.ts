// The little records a frame's numbers are kept in: places, turns, and a place on the ground with what was found there.
//
// Each is a class and never written out in braces. To the engine all records written out with the same names in the same order are
// one shape, whoever wrote them, and once any one of them anywhere in the page has held something that is no number (a height not
// known yet, say), every fraction written into any of the others is a number made. A class has a shape of its own.

/** A point or a direction, or any three numbers of that kind. */
export class Kept3 {
  x = 0.5;
  y = 0.5;
  z = 0.5;
  constructor(x = 0, y = 0, z = 0) {
    this.x = x;
    this.y = y;
    this.z = z;
  }
}

/** A point on the screen. */
export class Kept2 {
  x = 0.5;
  y = 0.5;
  constructor(x = 0, y = 0) {
    this.x = x;
    this.y = y;
  }
}

/** A turn. */
export class KeptTurn {
  x = 0.5;
  y = 0.5;
  z = 0.5;
  w = 0.5;
  constructor(x = 0, y = 0, z = 0, w = 1) {
    this.x = x;
    this.y = y;
    this.z = z;
    this.w = w;
  }
}

/** A place on the ground. */
export class KeptSpot {
  x = 0.5;
  z = 0.5;
  constructor(x = 0, z = 0) {
    this.x = x;
    this.z = z;
  }
}

/** A place on the ground asked about, and the height that was found there. */
export class KeptGround {
  x = 0.5;
  z = 0.5;
  y = 0.5;
}
