import { writeReport } from '../../../lib/server/report.ts';
import { post, readJson } from '../../../lib/server/route.ts';
import { oncePerTurn, readCourse, readReportRequest } from '../../../lib/server/talkRequest.ts';

export const maxDuration = 30;
export const POST = post(async (request) => {
  const body = await readJson(request);
  const course = readCourse(body.language);
  const report = readReportRequest(course, body);
  return Response.json(await oncePerTurn(`report ${report.reportId}`, () => writeReport(course, report)));
});
