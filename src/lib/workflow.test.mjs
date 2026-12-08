import test from "node:test";
import assert from "node:assert/strict";
import { decideNextStatus } from "./workflow.mjs";

test("non-executive approvals remain separate from HR processing", () => {
  assert.equal(decideNextStatus("AWAITING_HOD_RECOMMENDATION", "RECOMMEND", "NON_EXECUTIVE"), "HOD_RECOMMENDED");
  assert.equal(decideNextStatus("HOD_RECOMMENDED", "HR_APPROVE", "NON_EXECUTIVE"), "PENDING_HR_PROCESSING");
  assert.equal(decideNextStatus("PENDING_HR_PROCESSING", "RECORD_IN_BELINA", "NON_EXECUTIVE"), "RECORDED_IN_BELINA");
});

test("executive applications require HR review before chairperson decision", () => {
  assert.equal(decideNextStatus("AWAITING_HR_REVIEW", "FORWARD_EXECUTIVE", "EXECUTIVE_MANAGEMENT"), "AWAITING_EXECUTIVE_APPROVAL");
  assert.equal(decideNextStatus("AWAITING_EXECUTIVE_APPROVAL", "EXECUTIVE_APPROVE", "EXECUTIVE_MANAGEMENT"), "PENDING_HR_PROCESSING");
});

test("invalid role and status combinations cannot advance", () => {
  assert.equal(decideNextStatus("AWAITING_HR_REVIEW", "HR_APPROVE", "EXECUTIVE_MANAGEMENT"), null);
  assert.equal(decideNextStatus("AWAITING_EXECUTIVE_APPROVAL", "RECORD_IN_BELINA", "EXECUTIVE_MANAGEMENT"), null);
});
