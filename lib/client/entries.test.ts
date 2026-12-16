import { describe, expect, it } from "vitest";
import { tidySchoolName } from "./entries";

describe("tidySchoolName", () => {
  it("turns a name printed in capitals into a name", () => {
    expect(tidySchoolName("LAKESIDE COLLEGE")).toBe("Lakeside College");
    expect(tidySchoolName(" UNIVERSITY OF THE NORTH-WEST ")).toBe("University of the North-West");
  });
  it("leaves mixed case and bare acronyms alone", () => {
    expect(tidySchoolName("Whitmore University")).toBe("Whitmore University");
    expect(tidySchoolName("MIT")).toBe("MIT");
    expect(tidySchoolName("")).toBe("");
  });
});
