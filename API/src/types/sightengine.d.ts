// Type declarations for sightengine module
declare module 'sightengine' {
  interface SightEngineClient {
    check(models: string[]): SightEngineClient;
    set_file(file: string): Promise<any>;
  }

  function sightengine(apiUser: string, apiSecret: string): SightEngineClient;
  
  export = sightengine;
}
