# VRM Motions

The build registers each VRMA file in this folder as a one-shot motion of the VRM stage.

## Add a Motion

1. Put the VRMA file in this folder.
2. Give the file a kebab-case name, for example `peace-sign.vrma`.
3. Build the app again.

The file name without the extension is the motion name. A language model plays the motion with `<|ACT {"motion":"peace-sign"}|>`.
Give each file a name that tells what the gesture is, because the model selects a motion from its name only.

## License

Git ignores the VRMA files in this folder. Before you remove a file from `.gitignore`, read its license.

Many VRMA packs do not permit redistribution. For example, the terms of the VRoid Project pack of 7 motions prohibit distribution in a state where a person can extract the files.
A public repository distributes its files in this state. The same terms require a credit line for commercial use.
