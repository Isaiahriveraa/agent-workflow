# API design, protocols, and macros

## Clarity at the call site

Read the proposed use before finalizing a declaration. An argument label or return type should answer a question the caller actually has.

- Avoid type prefixes in Swift-only APIs. Modules disambiguate names. Keep a prefix when mirroring an Objective-C API, and avoid overly general names that force callers to qualify everything.
- Drop a leading `get` when the function returns its result directly, including async alternatives: `persistentPosts`, not `getPersistentPosts`.
- Use the narrowest access level that fits: `private` for an enclosing declaration and same-file extensions, `fileprivate` for the file, `internal` for the module (the default), `package` across a package, `public` for clients. Consider evolution and sendability before exposing types.
- Make illegal states hard to express. Use a private setter with a validating mutating method, an enum for closed states, or a typed `UUID` instead of a `String`.
- Use property wrappers for repeated access policies, such as `@Argument` or `@Published`. Key-path-based `@dynamicMemberLookup` can project through a wrapper, as in `$binding.title`.
- Use result builders for declarative syntax. Use a macro when the compiler could derive the repeated code.

## Protocols and generics

Start with concrete types. When overloads repeat the same logic across types, name the shared capability in a protocol and express the algorithm generically.

- A protocol requirement is a customization point. Code that knows only the protocol can dispatch to the conformer's implementation. A method declared only in an extension can instead be shadowed: a call through `any P` still uses the extension. Make it a requirement when conformers need to customize it.
- If every type would use the same default implementation, consider a constrained extension on an existing protocol instead. Extra protocol hierarchies add compile time and binary size.
- Prefer composition. If only part of `SIMD` makes sense, `GeometricVector<Storage: SIMD>` can wrap storage without promising all the operations of `GeometricVector: SIMD`. Inheritance also brings stored properties, initializer rules, and superclass obligations.
- A forced downcast often signals that a type relationship was lost. Look for a generic constraint before casting.

## Opaque and existential types

- Use `some P` when one concrete type per binding or result is enough. It preserves type relationships and allows specialization. As a parameter it introduces a generic type the caller supplies.
- Use `any P` when you need a runtime choice of conforming types, such as heterogeneous storage. Type erasure can lose associated-type relationships and introduce dynamic dispatch. Prefer `[MyModel]` over `[any Model]` for homogeneous data.
- An erased result may be exposed through its upper bound, but a parameter that consumes an unknown associated type needs a matching value. Open the existential through a generic helper taking `some P` to work with a fixed type inside that scope.
- Use primary associated types for relationships clients actually supply, as in `protocol Container<Item>`. `some Collection<Element>` hides a concrete collection while retaining its element type; `any Collection<any Animal>` constrains an existential.
- Use same-type requirements such as `where Self.CropType.FeedType == Self` to enforce relationships across protocols.

## Macros

Macro arguments are checked against the declared signature before expansion. Prefer an error that points to the invalid argument over a failure in generated code.

- Freestanding macros (`#foo`) produce expressions or declarations. Attached macros (`@Foo`) augment declarations in roles such as member, peer, accessor, member-attribute, extension, or body. Roles can compose, as in `@Observable`.
- Test the transformation directly with `assertMacroExpansion`. Inspect expanded Swift with Expand Macro, or break in `expansion` and inspect the syntax node with `po`.
- Throw an error when expansion cannot succeed. Use `context.addDiagnostic` for warnings and fix-its at a precise location.
