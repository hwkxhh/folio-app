import type { Presence } from "@/lib/types";
import { Avatar } from "./Avatar";

export function PeopleHere({ people }: { people: Presence["people"] }) {
  if (!people.length) return null;
  const label = people.length === 1 ? `${people[0].name.split(" ")[0]} is also here` : `${people.length} others here`;
  return (
    <span className="people-here" title={`Also here: ${people.map((person) => person.name).join(", ")}`}>
      {people.map((person) => (
        <Avatar key={person.id} {...person} />
      ))}
      <span className="label">{label}</span>
    </span>
  );
}
