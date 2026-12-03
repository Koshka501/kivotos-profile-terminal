import studentsData from '../data/students.json';
import {
  matchCautionStudent,
  matchComplementStudent,
  matchSimilarStudents,
} from './matching';
import { encodeProfileCode } from './profileCode';
import {
  evaluateArchetype,
  evaluateOrganization,
  evaluateRisks,
  evaluateSchools,
  evaluateSpecialAlerts,
  evaluateTacticalSpec,
} from './profileEngine';
import { calculateHexacoFactors, calculateScaleScores, type AnswerMap } from './scoring';
import type { DiagnosisResult, QuestionItem, ScaleScores, StudentProfile } from './types';

export const STUDENTS = studentsData as StudentProfile[];

/**
 * 24尺度スコアから全診断結果を生成する。
 */
export function buildDiagnosisFromScores(
  scores: ScaleScores,
  students: StudentProfile[] = STUDENTS
): DiagnosisResult {
  const hexaco = calculateHexacoFactors(scores);
  const profileCode = encodeProfileCode(scores);
  const alerts = evaluateSpecialAlerts(scores);
  const archetype = evaluateArchetype(scores);
  const { top: school, ranking: schoolRanking } = evaluateSchools(scores);
  const organization = evaluateOrganization(scores);
  const tactical = evaluateTacticalSpec(scores);
  const risks = evaluateRisks(scores);

  const similarStudents = matchSimilarStudents(scores, students);
  const similarIds = new Set([similarStudents[0].student.id, similarStudents[1].student.id]);
  const complementStudent = matchComplementStudent(scores, students, similarIds);

  const cautionExclude = new Set([...similarIds, complementStudent.student.id]);
  const cautionStudent = matchCautionStudent(scores, students, cautionExclude);

  return {
    scores,
    hexaco,
    profileCode,
    alerts,
    archetype,
    school,
    schoolRanking,
    organization,
    tactical,
    risks,
    similarStudents,
    complementStudent,
    cautionStudent,
  };
}

/**
 * 108問回答マップから直接診断結果を生成する。
 */
export function runFullDiagnosis(
  questions: QuestionItem[],
  answers: AnswerMap,
  students: StudentProfile[] = STUDENTS
): DiagnosisResult {
  const scores = calculateScaleScores(questions, answers);
  return buildDiagnosisFromScores(scores, students);
}
