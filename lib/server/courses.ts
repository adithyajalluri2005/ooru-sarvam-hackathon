// Every course, for the server. The browser only ever loads the one that was chosen.
import hindi from '../../course/hindi.json' with { type: 'json' };
import kannada from '../../course/kannada.json' with { type: 'json' };
import malayalam from '../../course/malayalam.json' with { type: 'json' };
import tamil from '../../course/tamil.json' with { type: 'json' };
import telugu from '../../course/telugu.json' with { type: 'json' };
import { makeCourse, type Course, type CourseFile } from '../course.ts';
import type { LanguageCode } from '../languages.ts';

const files = { ml: malayalam, te: telugu, ta: tamil, kn: kannada, hi: hindi } as unknown as Record<LanguageCode, CourseFile>;
const made = new Map<LanguageCode, Course>();

export function courseIn(code: LanguageCode): Course {
  const course = made.get(code) ?? makeCourse(files[code]);
  made.set(code, course);
  return course;
}
