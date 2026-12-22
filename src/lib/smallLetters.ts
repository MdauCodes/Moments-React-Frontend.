/** Account emails are always in small letters (owner, 22 Dec 2026): what is typed, pasted or filled in is shown and sent so. */
export function smallLetters(email: string): string {
  return email.toLowerCase();
}
