import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { serviceRequestInput } from "./service-requests";

const VALID = {
  submissionKey: "7b1e6a52-6d0e-4f6e-9a57-2d1c2b4f7a11",
  serviceIds: ["service"],
  message: "Paint two rooms",
  urgency: "flexible",
  wishedDate: "",
  name: "Erika Beispiel",
  phone: "",
  email: "erika@example.com",
  postalCode: "12345",
  city: "Musterstadt",
  street: "",
};
const issuesOf = (change: Record<string, unknown>) => {
  const result = serviceRequestInput.safeParse({ ...VALID, ...change });
  return result.success
    ? []
    : result.error.issues.map((issue) => `${String(issue.path[0])}:${issue.message}`);
};

describe("what a request for an offer must say", () => {
  test("a phone number or an e-mail address is enough", () => {
    assert.deepEqual(issuesOf({}), []);
    assert.deepEqual(issuesOf({ email: "", phone: "+49 100 2000" }), []);
    assert.deepEqual(issuesOf({ email: "" }), ["phone:contactRequired"]);
    assert.deepEqual(issuesOf({ email: "erika" }), ["email:emailInvalid"]);
    assert.deepEqual(issuesOf({ phone: "call me" }), ["phone:phoneInvalid"]);
  });

  test("a wished day comes with its date", () => {
    assert.deepEqual(issuesOf({ urgency: "date" }), ["wishedDate:dateRequired"]);
    assert.deepEqual(issuesOf({ urgency: "date", wishedDate: "2030-06-01" }), []);
    assert.equal(issuesOf({ urgency: "date", wishedDate: "tomorrow" }).length, 1);
  });

  test("the service, the work and the place are asked for, the street is not", () => {
    assert.deepEqual(
      issuesOf({ serviceIds: [], message: " ", postalCode: "", city: "", name: "" }),
      [
        "serviceIds:serviceRequired",
        "message:messageRequired",
        "name:nameRequired",
        "postalCode:postalCodeRequired",
        "city:cityRequired",
      ],
    );
  });
});
