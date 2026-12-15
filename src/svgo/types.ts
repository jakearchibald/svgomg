export interface SVGDimensions {
  width: number;
  height: number;
}

export interface OptimizeResult extends SVGDimensions {
  markup: string;
}
