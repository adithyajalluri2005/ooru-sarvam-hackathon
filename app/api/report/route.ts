import { writeReport } from '../../../lib/server/report.ts';
import { post, readJson } from '../../../lib/server/route.ts';
import { oncePerTurn, readReportRequest } from '../../../lib/server/talkRequest.ts';

export const maxDuration = 30;
export const POST = post(async (request) => {
  const report = readReportRequest(await readJson(request));
  return Response.json(await oncePerTurn(`report ${report.reportId}`, () => writeReport(report)));
});
