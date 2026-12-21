/** Server resource capabilities are necessary, but never substitute for the current action grant. */
export function itineraryActionAllowed(serverCapability: boolean | undefined, actionGranted: boolean): boolean {
  return serverCapability === true && actionGranted
}
