export function decideNextStatus(status, action, category) {
  if (status === "AWAITING_HOD_RECOMMENDATION" && ["RECOMMEND", "NOT_RECOMMEND"].includes(action)) {
    return action === "RECOMMEND" ? "HOD_RECOMMENDED" : "HOD_NOT_RECOMMENDED";
  }
  if (["HOD_RECOMMENDED", "HOD_NOT_RECOMMENDED"].includes(status)) {
    if (action === "HR_APPROVE" && category === "NON_EXECUTIVE") return "PENDING_HR_PROCESSING";
    if (action === "HR_DECLINE" && category === "NON_EXECUTIVE") return "HR_DECLINED";
  }
  if (status === "AWAITING_HR_REVIEW" && category === "EXECUTIVE_MANAGEMENT") {
    if (action === "FORWARD_EXECUTIVE") return "AWAITING_EXECUTIVE_APPROVAL";
    if (action === "HR_DECLINE") return "HR_DECLINED";
  }
  if (status === "AWAITING_EXECUTIVE_APPROVAL" && category === "EXECUTIVE_MANAGEMENT") {
    if (action === "EXECUTIVE_APPROVE") return "PENDING_HR_PROCESSING";
    if (action === "EXECUTIVE_DECLINE") return "EXECUTIVE_DECLINED";
  }
  if (status === "PENDING_HR_PROCESSING" && action === "RECORD_IN_BELINA") return "RECORDED_IN_BELINA";
  return null;
}
