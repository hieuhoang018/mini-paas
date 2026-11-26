export function cpuQuantity(millicores: number): string {
  return `${millicores}m`;
}

export function memoryQuantity(mebibytes: number): string {
  return `${mebibytes}Mi`;
}
