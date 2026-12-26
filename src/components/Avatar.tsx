export function Avatar({ id, name }: { id: string; name: string }) {
  return (
    <span className="avatar" data-user={id} aria-hidden="true">
      {name
        .split(" ")
        .map((part) => part[0])
        .join("")
        .slice(0, 2)}
    </span>
  );
}
