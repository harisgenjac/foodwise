import type { ReactNode } from "react";
import { render, screen } from "@testing-library/react";
import LocationMap from "./LocationMap.js";

// react-leaflet needs a real browser; plain stand-ins are enough to check the map's own wrapper.
vi.mock("react-leaflet", () => ({
  MapContainer: ({ children }: { children: ReactNode }) => <div data-testid="leaflet">{children}</div>,
  TileLayer: () => null,
  Marker: () => null,
  useMap: () => ({ setView: () => {}, getBounds: () => ({ contains: () => true }), getZoom: () => 14 }),
  useMapEvents: () => null,
}));

describe("LocationMap", () => {
  it("keeps Leaflet's z-indexes inside the map (isolate), so dialogs and the header stay above it", () => {
    render(
      <LocationMap
        value={null}
        center={{ latitude: 43.8563, longitude: 18.4131 }}
        onChange={() => {}}
        label="Karta"
      />,
    );
    expect(screen.getByRole("application", { name: "Karta" })).toHaveClass("isolate");
  });
});
