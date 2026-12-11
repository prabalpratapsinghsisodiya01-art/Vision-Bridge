// @react-google-maps/api@2.19.3's package.json points `types` at dist/index.d.ts, but the
// published dist/ does not contain it, so TypeScript sees the module as untyped. Declare the
// pieces the app uses, typing `libraries` with the loader's real exported type.
declare module '@react-google-maps/api' {
  import type { Libraries, LoaderOptions } from '@googlemaps/js-api-loader';

  export type { Libraries };

  export interface UseJsApiLoaderOptions extends Partial<LoaderOptions> {
    id: string;
    googleMapsApiKey: string;
  }

  export function useJsApiLoader(
    options: UseJsApiLoaderOptions,
  ): { isLoaded: boolean; loadError: Error | undefined };
}
