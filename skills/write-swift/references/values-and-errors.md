# Values and errors

## Model data with value types

- Start with `struct` or `enum`. Use a `class` for identity, shared mutable state, inheritance, or resource lifetime. A window or database connection has identity. A `Point` usually doesn't.
- Prefer `let` until mutation is needed. Compose values from values so copying, undo, diffing, and state restoration have the same meaning for every property.
- Model mutually exclusive states with an enum. Instead of coordinating `isSharing`, `selectedRows`, and `shareTarget` across several writes, put the data each state requires in its case.

## Copies that share storage

Copying a struct also copies any stored references. If two copies can mutate the same object, a forwarding setter alone doesn't give you independent values. Make the referenced object immutable or keep it private and copy before mutating shared storage.

For copy-on-write, wrap a final class in a struct. Check `isKnownUniquelyReferenced(&storage)` before each mutation. `Array`, `String`, and `Dictionary` use this strategy to share storage until a write.

```swift
struct Material {                       // value semantics preserved
  var roughness: Double
  private var _texture: Texture         // a class

  var color: Color {
    get { _texture.color }
    set {
      if !isKnownUniquelyReferenced(&_texture) { _texture = Texture(copying: _texture) }
      _texture.color = newValue
    }
  }
}
```

Check the guarantee by copying a material, changing one copy's color, and reading the other.

## Unique ownership

A noncopyable type (`~Copyable`) can represent an open resource such as a file descriptor. A `consuming` finishing method makes further use of that value a compile error. A noncopyable struct can also have a `deinit`. Declare parameter ownership explicitly: `borrowing` for read-only access, `consuming` to take ownership, or `inout`/`mutating` for temporary write access.

## Errors and optionals

- Throw recoverable errors, such as a failed network request. Reserve `precondition` and `fatalError` for violated programming invariants, not bad user input.
- Include the information needed to recover. An enum case like `duplicateFriend(String)` can identify which friend already exists.
- Use `guard` when a failed condition must exit. Use `if let` for an ordinary optional branch. Force-unwrap only if you can state the invariant. Prefer `#require` in tests or a precondition with a useful message.
- Typed throws (`throws(MyError)`) suit internal functions, generic error forwarding, and environments where boxing `any Error` is costly. On a public API, untyped `throws` leaves room to change the error type. It means `throws(any Error)`; a nonthrowing function corresponds to `throws(Never)`.
